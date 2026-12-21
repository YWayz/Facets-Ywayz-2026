using System.Collections.Concurrent;
using System.Net.WebSockets;
using System.Text;
using System.Text.Json;
using Facets.Core.Kiosks.Interfaces;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace Facets.Infrastructure.Kiosks;

/// <summary>
/// The real kiosk card terminal: PAYable ECR over WebSocket (their "WAN" mode, https://ecr-git-demo.payable.lk/).
/// <para>
/// This server keeps ONE connection to PAYable's ECR network and sends every payment over it, naming the terminal by its serial
/// number, so any number of kiosks (one terminal each) share the connection. A payment is started on the terminal, the cardholder taps
/// or inserts the card on it, and the terminal answers on the same connection with <c>STATUS_SUCCESS</c> (approval code, card, ids) or a
/// failure status. The kiosk page polls <see cref="GetStatus"/> and never talks to the terminal itself.
/// </para>
/// <para>
/// Session state is kept in memory (like the fake terminal), so it is a singleton and the connection must be held by a single instance:
/// ECR refuses a second connection with the same POS name (HTTP 429). Run one API instance, or give each instance its own POS name
/// and authorise it on the terminals.
/// </para>
/// </summary>
internal sealed class PayableEcrKioskTerminal : IKioskPaymentTerminal, IDisposable
{
    private static readonly TimeSpan SessionRetention = TimeSpan.FromHours(6);

    private sealed class Session
    {
        public required string SessionId { get; init; }
        public required string Serial { get; init; }
        public required int RequestId { get; init; }
        public required string RequestJson { get; init; }
        public string? AuthCode { get; init; }
        public DateTimeOffset StartedAt { get; init; } = DateTimeOffset.UtcNow;

        public KioskTerminalPaymentStatus Status = KioskTerminalPaymentStatus.Pending;
        public KioskTerminalApproval? Approval;
        public string? FailureReason;
        public bool StopRequested;
        public bool AuthSent;
        public bool AwaitingAuth;
    }

    private readonly PayableEcrSettings _settings;
    private readonly ILogger<PayableEcrKioskTerminal> _logger;
    private readonly ConcurrentDictionary<string, Session> _sessions = new();
    private readonly ConcurrentDictionary<string, Session> _byRequest = new();
    private readonly SemaphoreSlim _connectLock = new(1, 1);
    private readonly SemaphoreSlim _sendLock = new(1, 1);
    private ClientWebSocket? _socket;
    private CancellationTokenSource? _loopCancellation;
    private int _lastRequestId = (int)((DateTimeOffset.UtcNow.ToUnixTimeSeconds() - 1_700_000_000) * 10);

    public PayableEcrKioskTerminal(IOptions<KioskTerminalSettings> settings, ILogger<PayableEcrKioskTerminal> logger)
    {
        _settings = settings.Value.PayableEcr;
        _logger = logger;
    }

    public async Task<KioskTerminalSession> StartPayment(decimal amount, string reference, Guid? kioskDeviceId, CancellationToken token)
    {
        var terminal = ResolveTerminal(kioskDeviceId);

        PruneOldSessions();

        int requestId = Interlocked.Increment(ref _lastRequestId);

        var request = new Dictionary<string, object?>
        {
            ["terminal"] = terminal.Serial,
            ["endpoint"] = "PAYMENT",
            ["method"] = "CARD",
            ["amount"] = Math.Round(amount, 2),
            ["id"] = requestId,
            ["order_tracking"] = reference,
        };

        var session = new Session
        {
            SessionId = Guid.NewGuid().ToString("N"),
            Serial = terminal.Serial,
            RequestId = requestId,
            RequestJson = JsonSerializer.Serialize(request),
            AuthCode = terminal.AuthCode,
        };

        _sessions[session.SessionId] = session;
        _byRequest[RequestKey(session.Serial, session.RequestId)] = session;

        try
        {
            await EnsureConnected(token);
            await Send(session.RequestJson, token);

            _logger.LogInformation("PAYable payment {SessionId} started on terminal {Terminal} for {Amount} (reference {Reference})", session.SessionId, session.Serial, amount, reference);
        }
        catch (Exception ex) when (ex is not OperationCanceledException || token.IsCancellationRequested is false)
        {
            // The kiosk polls the session and shows the decline, so staff can step in; nothing was sent to the terminal.
            Fail(session, $"Could not reach PAYable: {ex.Message}");

            _logger.LogError(ex, "PAYable payment {SessionId} could not be started on terminal {Terminal}", session.SessionId, session.Serial);
        }

        return new KioskTerminalSession(session.SessionId);
    }

    public async Task<KioskTerminalPaymentStatus> GetStatus(string sessionId, CancellationToken token)
    {
        if (_sessions.TryGetValue(sessionId, out var session) is false)
        {
            // Session state lives in memory: after a restart the outcome is unknown, so never report it as approved.
            _logger.LogWarning("PAYable payment session {SessionId} is unknown (the server restarted?); reporting a time-out", sessionId);

            return KioskTerminalPaymentStatus.TimedOut;
        }

        if (session.Status is KioskTerminalPaymentStatus.Pending
            && DateTimeOffset.UtcNow - session.StartedAt > TimeSpan.FromSeconds(Math.Max(1, _settings.PaymentTimeoutSeconds)))
        {
            session.StopRequested = true;
            session.Status = KioskTerminalPaymentStatus.TimedOut;

            _logger.LogWarning("PAYable payment {SessionId} on terminal {Terminal} timed out after {Seconds}s; stopping it", sessionId, session.Serial, _settings.PaymentTimeoutSeconds);

            await TrySendStop(session.Serial, token);
        }

        return session.Status;
    }

    public async Task Cancel(string sessionId, CancellationToken token)
    {
        if (_sessions.TryGetValue(sessionId, out var session) is false || session.Status is not KioskTerminalPaymentStatus.Pending) return;

        session.StopRequested = true;
        session.Status = KioskTerminalPaymentStatus.Cancelled;

        _logger.LogInformation("PAYable payment {SessionId} on terminal {Terminal} was cancelled at the kiosk", sessionId, session.Serial);

        await TrySendStop(session.Serial, token);
    }

    public Task<KioskTerminalApproval?> GetApproval(string sessionId, CancellationToken token) =>
        Task.FromResult(_sessions.TryGetValue(sessionId, out var session) && session.Status is KioskTerminalPaymentStatus.Approved ? session.Approval : null);

    public Task<string?> GetFailureReason(string sessionId, CancellationToken token) =>
        Task.FromResult(_sessions.TryGetValue(sessionId, out var session) ? session.FailureReason : null);

    // ---------------------------------------------------------------------------------------------------------------------------
    // Terminal lookup
    // ---------------------------------------------------------------------------------------------------------------------------

    private PayableEcrTerminal ResolveTerminal(Guid? kioskDeviceId)
    {
        var usable = _settings.Terminals.Where(t => string.IsNullOrWhiteSpace(t.Serial) is false).ToList();

        if (kioskDeviceId is { } id)
        {
            var own = usable.FirstOrDefault(t => Guid.TryParse(t.DeviceId, out var configured) && configured == id);

            if (own is not null) return own;
        }

        var shared = usable.FirstOrDefault(t => string.IsNullOrWhiteSpace(t.DeviceId));

        if (shared is not null) return shared;

        throw new InvalidOperationException($"No PAYable terminal is set up for kiosk {kioskDeviceId?.ToString() ?? "(unknown)"}. Add it to KioskTerminalSettings:PayableEcr:Terminals.");
    }

    private static string RequestKey(string serial, int requestId) => $"{serial.ToUpperInvariant()}|{requestId}";

    private void PruneOldSessions()
    {
        var limit = DateTimeOffset.UtcNow - SessionRetention;

        foreach (var (key, session) in _sessions)
        {
            if (session.StartedAt >= limit) continue;

            _sessions.TryRemove(key, out _);
            _byRequest.TryRemove(RequestKey(session.Serial, session.RequestId), out _);
        }
    }

    // ---------------------------------------------------------------------------------------------------------------------------
    // Connection
    // ---------------------------------------------------------------------------------------------------------------------------

    private async Task EnsureConnected(CancellationToken token)
    {
        if (_socket is { State: WebSocketState.Open }) return;

        await _connectLock.WaitAsync(token);

        try
        {
            if (_socket is { State: WebSocketState.Open }) return;

            DisposeSocket();

            if (string.IsNullOrWhiteSpace(_settings.Token)) throw new InvalidOperationException("The PAYable token is not configured (KioskTerminalSettings:PayableEcr:Token).");

            var socket = new ClientWebSocket();
            socket.Options.KeepAliveInterval = TimeSpan.FromSeconds(20);

            var address = new Uri($"{_settings.Url}?token={Uri.EscapeDataString(_settings.Token)}&pos={Uri.EscapeDataString(_settings.PosName)}");

            using var connectTimeout = CancellationTokenSource.CreateLinkedTokenSource(token);
            connectTimeout.CancelAfter(TimeSpan.FromSeconds(Math.Max(3, _settings.ConnectTimeoutSeconds)));

            try
            {
                await socket.ConnectAsync(address, connectTimeout.Token);
            }
            catch (Exception ex)
            {
                socket.Dispose();

                // PAYable answers a bad handshake with HTTP 400 (no token / POS name), 401 (invalid token) or 429 (POS name already connected).
                string hint = ex.Message.Contains("429") ? " The POS name is already connected (another instance of this system?)."
                            : ex.Message.Contains("401") ? " The token was rejected."
                            : string.Empty;

                throw new InvalidOperationException($"The connection to PAYable ECR failed.{hint}", ex);
            }

            _loopCancellation = new CancellationTokenSource();
            _socket = socket;

            _ = Task.Run(() => ReceiveLoop(socket, _loopCancellation.Token));

            _logger.LogInformation("Connected to PAYable ECR as POS {PosName}", _settings.PosName);
        }
        finally
        {
            _connectLock.Release();
        }
    }

    private void DisposeSocket()
    {
        try { _loopCancellation?.Cancel(); } catch { /* already gone */ }

        _socket?.Dispose();
        _socket = null;
    }

    private async Task Send(string json, CancellationToken token)
    {
        var socket = _socket ?? throw new InvalidOperationException("Not connected to PAYable ECR.");

        await _sendLock.WaitAsync(token);

        try
        {
            await socket.SendAsync(Encoding.UTF8.GetBytes(json), WebSocketMessageType.Text, endOfMessage: true, token);
        }
        finally
        {
            _sendLock.Release();
        }
    }

    private async Task TrySendStop(string serial, CancellationToken token)
    {
        try
        {
            await Send(JsonSerializer.Serialize(new Dictionary<string, object?> { ["terminal"] = serial, ["endpoint"] = "STOP" }), token);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Could not send the stop request to PAYable terminal {Terminal}", serial);
        }
    }

    private async Task ReceiveLoop(ClientWebSocket socket, CancellationToken token)
    {
        var buffer = new byte[8192];

        try
        {
            while (socket.State is WebSocketState.Open && token.IsCancellationRequested is false)
            {
                using var message = new MemoryStream();
                WebSocketReceiveResult result;

                do
                {
                    result = await socket.ReceiveAsync(buffer, token);

                    if (result.MessageType is WebSocketMessageType.Close) return;

                    message.Write(buffer, 0, result.Count);
                }
                while (result.EndOfMessage is false);

                if (result.MessageType is WebSocketMessageType.Text)
                    await HandleMessage(Encoding.UTF8.GetString(message.ToArray()), token);
            }
        }
        catch (OperationCanceledException)
        {
            // shutting down
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "The PAYable ECR connection was lost");
        }
        finally
        {
            if (ReferenceEquals(_socket, socket)) _socket = null;

            _logger.LogInformation("PAYable ECR connection closed");
        }
    }

    // ---------------------------------------------------------------------------------------------------------------------------
    // Messages from PAYable
    // ---------------------------------------------------------------------------------------------------------------------------

    private async Task HandleMessage(string json, CancellationToken token)
    {
        try
        {
            using var document = JsonDocument.Parse(json);
            var root = document.RootElement;

            string status = Text(root, "status") ?? string.Empty;
            string? origin = Text(root, "origin");
            JsonElement request = root.TryGetProperty("request", out var r) && r.ValueKind is JsonValueKind.Object ? r : default;
            string? serial = origin ?? (request.ValueKind is JsonValueKind.Object ? Text(request, "terminal") : null);
            string? error = Text(root, "error");

            // Authorisation answers carry no payment id: they apply to the sessions waiting for that terminal.
            if (status is "STATUS_TERMINAL_AUTHORIZED" or "STATUS_TERMINAL_AUTHORIZED_ALREADY")
            {
                foreach (var waiting in WaitingForAuth(serial))
                {
                    waiting.AwaitingAuth = false;
                    await Send(waiting.RequestJson, token);
                }

                return;
            }

            if (status is "STATUS_INVALID_AUTHCODE")
            {
                foreach (var waiting in WaitingForAuth(serial)) Fail(waiting, "The terminal rejected the authorisation code.");

                return;
            }

            int? requestId = request.ValueKind is JsonValueKind.Object && request.TryGetProperty("id", out var idElement) && idElement.TryGetInt32(out var parsedId) ? parsedId : null;

            if (serial is null || requestId is null || _byRequest.TryGetValue(RequestKey(serial, requestId.Value), out var session) is false)
            {
                _logger.LogDebug("PAYable message {Status} matches no open payment", status);
                return;
            }

            switch (status)
            {
                case "STATUS_SUCCESS":
                    Approve(session, root);
                    break;

                case "STATUS_TERMINAL_UNAUTHORIZED":
                    if (session.AuthSent is false && string.IsNullOrWhiteSpace(session.AuthCode) is false)
                    {
                        // First time this system uses the terminal: authorise it with the code from the terminal's ECR app, then resend.
                        session.AuthSent = true;
                        session.AwaitingAuth = true;

                        object authCode = long.TryParse(session.AuthCode, out var numeric) ? numeric : session.AuthCode!;

                        await Send(JsonSerializer.Serialize(new Dictionary<string, object?> { ["terminal"] = session.Serial, ["auth_code"] = authCode }), token);
                    }
                    else
                    {
                        Fail(session, "The terminal is not authorised for this system and no usable authorisation code is configured.");
                    }
                    break;

                case "STATUS_TERMINAL_UNREACHABLE":
                    Fail(session, "The terminal is offline or not connected to PAYable.");
                    break;

                case "STATUS_BUSY":
                    Fail(session, "The terminal is busy with another payment.");
                    break;

                case "STATUS_NOT_LOGIN":
                    Fail(session, "The PAYable app on the terminal is not logged in.");
                    break;

                case "STATUS_API_UNREACHABLE":
                    Fail(session, "The PAYable app is not available on the terminal.");
                    break;

                default:
                    // STATUS_FAILED, STATUS_INVALID_AMOUNT, STATUS_INVALID_DATA and anything new. A failure that answers our own stop request
                    // keeps the status the kiosk already reported (cancelled or timed out).
                    if (session.StopRequested is false) Fail(session, string.IsNullOrWhiteSpace(error) ? status : error!);
                    break;
            }
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Could not process a PAYable ECR message: {Message}", json.Length > 400 ? json[..400] : json);
        }
    }

    private IEnumerable<Session> WaitingForAuth(string? serial) =>
        _sessions.Values.Where(s => s.AwaitingAuth && s.Status is KioskTerminalPaymentStatus.Pending
                                    && string.Equals(s.Serial, serial, StringComparison.OrdinalIgnoreCase)).ToList();

    private void Approve(Session session, JsonElement root)
    {
        string? approvalCode = Text(root, "approval_code") ?? Text(root, "rrn");
        string? txid = Text(root, "txid");
        string? cardNumber = Text(root, "card_no");
        string reference = approvalCode ?? txid ?? session.RequestId.ToString();

        // "XXXX-XXXX-XXXX-5050": the last four digits are the only part kept.
        string? lastFour = cardNumber is { Length: >= 4 } && cardNumber[^4..].All(char.IsDigit) ? cardNumber[^4..] : null;

        bool lateApproval = session.Status is not KioskTerminalPaymentStatus.Pending;

        session.Approval = new KioskTerminalApproval(reference, lastFour, Text(root, "card_type"));
        session.Status = KioskTerminalPaymentStatus.Approved;

        if (lateApproval)
        {
            // The card was charged after the kiosk had cancelled or given up. The money was taken, so it is never dropped silently.
            _logger.LogError("PAYable terminal {Terminal} APPROVED payment {SessionId} (approval {Approval}, txid {TxId}) after the kiosk had cancelled or timed out it. Reconcile it by hand.",
                             session.Serial, session.SessionId, reference, txid);
        }
        else
        {
            _logger.LogInformation("PAYable payment {SessionId} approved on terminal {Terminal} (approval {Approval}, txid {TxId})", session.SessionId, session.Serial, reference, txid);
        }
    }

    private void Fail(Session session, string reason)
    {
        if (session.Status is not KioskTerminalPaymentStatus.Pending) return;

        session.FailureReason = reason;
        session.Status = KioskTerminalPaymentStatus.Declined;

        _logger.LogWarning("PAYable payment {SessionId} on terminal {Terminal} failed: {Reason}", session.SessionId, session.Serial, reason);
    }

    private static string? Text(JsonElement element, string name) =>
        element.ValueKind is JsonValueKind.Object && element.TryGetProperty(name, out var value)
            ? value.ValueKind switch
            {
                JsonValueKind.String => value.GetString(),
                JsonValueKind.Number => value.GetRawText(),
                _ => null
            }
            : null;

    public void Dispose()
    {
        DisposeSocket();
        _connectLock.Dispose();
        _sendLock.Dispose();
    }
}
