using System.Collections.Concurrent;
using System.Net.WebSockets;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Hosting.Server;
using Microsoft.AspNetCore.Hosting.Server.Features;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace Facets.Infrastructure.Tests;

/// <summary>
/// A stand-in for PAYable's ECR network, speaking the protocol of https://ecr-git-demo.payable.lk/ (WAN mode): a WebSocket handshake with
/// ?token=&amp;pos=, an authorisation request per terminal, PAYMENT and STOP requests, and the terminal's replies. Each test decides how a
/// payment is answered.
/// </summary>
internal sealed class FakePayableEcrServer : IAsyncDisposable
{
    public const string Token = "test-token";

    private readonly WebApplication _app;
    private readonly ConcurrentDictionary<string, bool> _connectedPosNames = new(StringComparer.OrdinalIgnoreCase);

    /// <summary>Every JSON message the terminal side received, in order.</summary>
    public ConcurrentQueue<JsonElement> Received { get; } = new();

    /// <summary>How the fake terminal answers a PAYMENT request. Return no replies to leave the payment open.</summary>
    public Func<JsonElement, IEnumerable<string>> OnPayment { get; set; } = _ => Array.Empty<string>();

    /// <summary>Terminals that have been authorised (serial numbers) - answers STATUS_TERMINAL_UNAUTHORIZED to payments for any other.</summary>
    public ConcurrentDictionary<string, bool> AuthorisedTerminals { get; } = new(StringComparer.OrdinalIgnoreCase);

    /// <summary>When set, an authorisation request is answered with this auth code check (the code the terminal shows).</summary>
    public string? ExpectedAuthCode { get; set; }

    public int Port { get; }

    public string Url => $"ws://127.0.0.1:{Port}";

    private FakePayableEcrServer(WebApplication app, int port)
    {
        _app = app;
        Port = port;
    }

    public static async Task<FakePayableEcrServer> Start()
    {
        var builder = WebApplication.CreateSlimBuilder();
        builder.WebHost.UseUrls("http://127.0.0.1:0");
        builder.Logging.ClearProviders();

        var app = builder.Build();
        FakePayableEcrServer? server = null;

        app.UseWebSockets();
        app.Map("/", async context =>
        {
            if (context.WebSockets.IsWebSocketRequest is false)
            {
                context.Response.StatusCode = 400;
                return;
            }

            string? token = context.Request.Query["token"];
            string? pos = context.Request.Query["pos"];

            if (string.IsNullOrEmpty(token) || string.IsNullOrEmpty(pos)) { context.Response.StatusCode = 400; return; }
            if (token != Token) { context.Response.StatusCode = 401; return; }
            if (server!._connectedPosNames.TryAdd(pos, true) is false) { context.Response.StatusCode = 429; return; }

            try
            {
                using var socket = await context.WebSockets.AcceptWebSocketAsync();
                await server.Serve(socket, context.RequestAborted);
            }
            finally
            {
                server._connectedPosNames.TryRemove(pos, out _);
            }
        });

        await app.StartAsync();

        int port = new Uri(app.Services.GetRequiredService<IServer>().Features.Get<IServerAddressesFeature>()!.Addresses.First()).Port;
        server = new FakePayableEcrServer(app, port);

        return server;
    }

    private WebSocket? _activeSocket;

    /// <summary>Sends a message to the connected system on the terminal's own initiative (a late answer, for example).</summary>
    public async Task Push(string json)
    {
        var socket = _activeSocket ?? throw new InvalidOperationException("Nothing is connected.");

        await socket.SendAsync(Encoding.UTF8.GetBytes(json), WebSocketMessageType.Text, true, CancellationToken.None);
    }

    private async Task Serve(WebSocket socket, CancellationToken token)
    {
        _activeSocket = socket;

        var buffer = new byte[8192];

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

            var request = JsonDocument.Parse(message.ToArray()).RootElement.Clone();
            Received.Enqueue(request);

            foreach (string reply in Reply(request))
                await socket.SendAsync(Encoding.UTF8.GetBytes(reply), WebSocketMessageType.Text, true, token);
        }
    }

    private IEnumerable<string> Reply(JsonElement request)
    {
        string serial = request.TryGetProperty("terminal", out var t) ? t.GetString()! : "";

        if (request.TryGetProperty("auth_code", out var code))
        {
            bool accepted = ExpectedAuthCode is null || code.ToString() == ExpectedAuthCode;

            if (accepted) AuthorisedTerminals[serial] = true;

            yield return accepted
                ? $"{{\"origin\":\"{serial}\",\"request\":{request.GetRawText()},\"status\":\"STATUS_TERMINAL_AUTHORIZED\"}}"
                : $"{{\"origin\":\"{serial}\",\"request\":{request.GetRawText()},\"status\":\"STATUS_INVALID_AUTHCODE\"}}";
            yield break;
        }

        string endpoint = request.TryGetProperty("endpoint", out var e) ? e.GetString()! : "";

        if (endpoint == "PAYMENT")
        {
            if (AuthorisedTerminals.ContainsKey(serial) is false)
            {
                yield return $"{{\"origin\":\"{serial}\",\"request\":{request.GetRawText()},\"status\":\"STATUS_TERMINAL_UNAUTHORIZED\"}}";
                yield break;
            }

            foreach (string reply in OnPayment(request)) yield return reply;
        }
    }

    public static string Success(JsonElement request, string approval = "408809", string card = "XXXX-XXXX-XXXX-5050") =>
        $"{{\"approval_code\":\"{approval}\",\"card_name\":\"TEST/CARD\",\"card_no\":\"{card}\",\"card_type\":\"MASTER\",\"mid\":\"242332553252353\"," +
        $"\"origin\":\"{request.GetProperty("terminal").GetString()}\",\"request\":{request.GetRawText()},\"status\":\"STATUS_SUCCESS\",\"tid\":\"24343227\",\"txid\":44910}}";

    public static string Failed(JsonElement request, string error) =>
        $"{{\"error\":\"{error}\",\"origin\":\"{request.GetProperty("terminal").GetString()}\",\"request\":{request.GetRawText()},\"status\":\"STATUS_FAILED\"}}";

    public static string WithStatus(JsonElement request, string status) =>
        $"{{\"origin\":\"{request.GetProperty("terminal").GetString()}\",\"request\":{request.GetRawText()},\"status\":\"{status}\"}}";

    public async ValueTask DisposeAsync()
    {
        await _app.StopAsync();
        await _app.DisposeAsync();
    }
}
