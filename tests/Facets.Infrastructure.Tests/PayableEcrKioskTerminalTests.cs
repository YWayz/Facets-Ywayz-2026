using Facets.Core.Kiosks.Interfaces;
using Facets.Infrastructure.Kiosks;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Xunit;

namespace Facets.Infrastructure.Tests;

/// <summary>The PAYable ECR kiosk terminal against a stand-in for PAYable's ECR network.</summary>
public sealed class PayableEcrKioskTerminalTests : IAsyncLifetime
{
    private static readonly Guid Kiosk1 = Guid.Parse("11111111-1111-1111-1111-111111111111");
    private static readonly Guid Kiosk2 = Guid.Parse("22222222-2222-2222-2222-222222222222");
    private const string Terminal1 = "PP35271812000161";
    private const string Terminal2 = "PP35271812000262";

    private FakePayableEcrServer _server = null!;
    private PayableEcrKioskTerminal _terminal = null!;

    public async Task InitializeAsync()
    {
        _server = await FakePayableEcrServer.Start();

        // Both terminals are already authorised unless a test says otherwise.
        _server.AuthorisedTerminals[Terminal1] = true;
        _server.AuthorisedTerminals[Terminal2] = true;

        _terminal = Create();
    }

    public async Task DisposeAsync()
    {
        _terminal.Dispose();
        await _server.DisposeAsync();
    }

    private PayableEcrKioskTerminal Create(Action<PayableEcrSettings>? change = null, string token = FakePayableEcrServer.Token, string pos = "TEST-POS")
    {
        var ecr = new PayableEcrSettings
        {
            Url = _server.Url,
            Token = token,
            PosName = pos,
            PaymentTimeoutSeconds = 30,
            ConnectTimeoutSeconds = 5,
            Terminals =
            {
                new PayableEcrTerminal { DeviceId = Kiosk1.ToString(), Serial = Terminal1 },
                new PayableEcrTerminal { DeviceId = Kiosk2.ToString(), Serial = Terminal2 },
            },
        };

        change?.Invoke(ecr);

        return new PayableEcrKioskTerminal(Options.Create(new KioskTerminalSettings { Provider = KioskTerminalSettings.PayableEcrProvider, PayableEcr = ecr }),
                                           NullLogger<PayableEcrKioskTerminal>.Instance);
    }

    private static async Task<KioskTerminalPaymentStatus> WaitFor(PayableEcrKioskTerminal terminal, string sessionId, KioskTerminalPaymentStatus expected, int seconds = 5)
    {
        var until = DateTimeOffset.UtcNow.AddSeconds(seconds);
        var status = await terminal.GetStatus(sessionId, default);

        while (status != expected && DateTimeOffset.UtcNow < until)
        {
            await Task.Delay(50);
            status = await terminal.GetStatus(sessionId, default);
        }

        return status;
    }

    private static async Task WaitUntil(Func<bool> condition, int seconds = 5)
    {
        var until = DateTimeOffset.UtcNow.AddSeconds(seconds);

        while (condition() is false && DateTimeOffset.UtcNow < until) await Task.Delay(25);
    }

    [Fact]
    public async Task Approved_payment_reports_the_approval_code_and_the_last_four_digits()
    {
        _server.OnPayment = request => new[] { FakePayableEcrServer.Success(request, approval: "408809", card: "XXXX-XXXX-XXXX-5050") };

        var session = await _terminal.StartPayment(3000m, "INV-100", Kiosk1, default);

        Assert.Equal(KioskTerminalPaymentStatus.Approved, await WaitFor(_terminal, session.SessionId, KioskTerminalPaymentStatus.Approved));

        var approval = await _terminal.GetApproval(session.SessionId, default);

        Assert.NotNull(approval);
        Assert.Equal("408809", approval!.Reference);
        Assert.Equal("5050", approval.LastFourDigits);
        Assert.Equal("MASTER", approval.CardType);

        // The request carried the amount, our reference and the terminal's serial number, as PAYable's documentation asks.
        var sent = Assert.Single(_server.Received);
        Assert.Equal("PAYMENT", sent.GetProperty("endpoint").GetString());
        Assert.Equal("CARD", sent.GetProperty("method").GetString());
        Assert.Equal(3000m, sent.GetProperty("amount").GetDecimal());
        Assert.Equal("INV-100", sent.GetProperty("order_tracking").GetString());
        Assert.Equal(Terminal1, sent.GetProperty("terminal").GetString());
    }

    [Fact]
    public async Task Payment_stays_pending_until_the_cardholder_finishes()
    {
        var session = await _terminal.StartPayment(500m, "INV-101", Kiosk1, default);

        await WaitUntil(() => _server.Received.Count == 1);

        Assert.Equal(KioskTerminalPaymentStatus.Pending, await _terminal.GetStatus(session.SessionId, default));
        Assert.Null(await _terminal.GetApproval(session.SessionId, default));
    }

    [Fact]
    public async Task Declined_payment_is_reported_with_the_reason()
    {
        _server.OnPayment = request => new[] { FakePayableEcrServer.Failed(request, "Transaction declined by the bank") };

        var session = await _terminal.StartPayment(500m, "INV-102", Kiosk1, default);

        Assert.Equal(KioskTerminalPaymentStatus.Declined, await WaitFor(_terminal, session.SessionId, KioskTerminalPaymentStatus.Declined));
        Assert.Equal("Transaction declined by the bank", await _terminal.GetFailureReason(session.SessionId, default));
        Assert.Null(await _terminal.GetApproval(session.SessionId, default));
    }

    [Theory]
    [InlineData("STATUS_TERMINAL_UNREACHABLE", "offline")]
    [InlineData("STATUS_BUSY", "busy")]
    [InlineData("STATUS_NOT_LOGIN", "not logged in")]
    public async Task Terminal_problems_decline_the_payment_with_a_readable_reason(string status, string expectedText)
    {
        _server.OnPayment = request => new[] { FakePayableEcrServer.WithStatus(request, status) };

        var session = await _terminal.StartPayment(500m, "INV-103", Kiosk1, default);

        Assert.Equal(KioskTerminalPaymentStatus.Declined, await WaitFor(_terminal, session.SessionId, KioskTerminalPaymentStatus.Declined));
        Assert.Contains(expectedText, await _terminal.GetFailureReason(session.SessionId, default), StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task A_terminal_not_yet_authorised_is_authorised_with_the_auth_code_and_the_payment_is_resent()
    {
        _server.AuthorisedTerminals.Clear();
        _server.ExpectedAuthCode = "44280";
        _server.OnPayment = request => new[] { FakePayableEcrServer.Success(request) };

        var terminal = Create(s => s.Terminals[0].AuthCode = "44280");

        try
        {
            var session = await terminal.StartPayment(1000m, "INV-104", Kiosk1, default);

            Assert.Equal(KioskTerminalPaymentStatus.Approved, await WaitFor(terminal, session.SessionId, KioskTerminalPaymentStatus.Approved));

            // payment (refused: unauthorised) -> auth request with the code -> the same payment again
            var kinds = _server.Received.Select(m => m.TryGetProperty("auth_code", out _) ? "auth" : m.GetProperty("endpoint").GetString()).ToList();

            Assert.Equal(new[] { "PAYMENT", "auth", "PAYMENT" }, kinds);
            Assert.Equal(44280, _server.Received.Single(m => m.TryGetProperty("auth_code", out _)).GetProperty("auth_code").GetInt32());
        }
        finally
        {
            terminal.Dispose();
        }
    }

    [Fact]
    public async Task A_wrong_auth_code_declines_the_payment()
    {
        _server.AuthorisedTerminals.Clear();
        _server.ExpectedAuthCode = "44280";

        var terminal = Create(s => s.Terminals[0].AuthCode = "11111");

        try
        {
            var session = await terminal.StartPayment(1000m, "INV-105", Kiosk1, default);

            Assert.Equal(KioskTerminalPaymentStatus.Declined, await WaitFor(terminal, session.SessionId, KioskTerminalPaymentStatus.Declined));
            Assert.Contains("authorisation code", await terminal.GetFailureReason(session.SessionId, default));
        }
        finally
        {
            terminal.Dispose();
        }
    }

    [Fact]
    public async Task An_unauthorised_terminal_without_an_auth_code_declines_the_payment()
    {
        _server.AuthorisedTerminals.Clear();

        var session = await _terminal.StartPayment(1000m, "INV-106", Kiosk1, default);

        Assert.Equal(KioskTerminalPaymentStatus.Declined, await WaitFor(_terminal, session.SessionId, KioskTerminalPaymentStatus.Declined));
        Assert.Contains("not authorised", await _terminal.GetFailureReason(session.SessionId, default));
    }

    [Fact]
    public async Task Cancelling_sends_a_stop_request_to_the_terminal_and_reports_cancelled()
    {
        var session = await _terminal.StartPayment(500m, "INV-107", Kiosk1, default);

        await WaitUntil(() => _server.Received.Count == 1);
        await _terminal.Cancel(session.SessionId, default);
        await WaitUntil(() => _server.Received.Count == 2);

        Assert.Equal(KioskTerminalPaymentStatus.Cancelled, await _terminal.GetStatus(session.SessionId, default));

        var stop = _server.Received.Last();
        Assert.Equal("STOP", stop.GetProperty("endpoint").GetString());
        Assert.Equal(Terminal1, stop.GetProperty("terminal").GetString());
    }

    [Fact]
    public async Task A_payment_left_open_too_long_is_stopped_and_reported_as_timed_out()
    {
        var terminal = Create(s => s.PaymentTimeoutSeconds = 1);

        try
        {
            var session = await terminal.StartPayment(500m, "INV-108", Kiosk1, default);

            await Task.Delay(1300);

            Assert.Equal(KioskTerminalPaymentStatus.TimedOut, await terminal.GetStatus(session.SessionId, default));

            await WaitUntil(() => _server.Received.Count == 2);

            Assert.Equal("STOP", _server.Received.Last().GetProperty("endpoint").GetString());
        }
        finally
        {
            terminal.Dispose();
        }
    }

    [Fact]
    public async Task Each_kiosk_pays_on_its_own_terminal_over_the_one_connection()
    {
        _server.OnPayment = request => new[] { FakePayableEcrServer.Success(request, approval: request.GetProperty("terminal").GetString() == Terminal1 ? "AAA111" : "BBB222") };

        var first = await _terminal.StartPayment(100m, "INV-A", Kiosk1, default);
        var second = await _terminal.StartPayment(200m, "INV-B", Kiosk2, default);

        await WaitFor(_terminal, first.SessionId, KioskTerminalPaymentStatus.Approved);
        await WaitFor(_terminal, second.SessionId, KioskTerminalPaymentStatus.Approved);

        Assert.Equal("AAA111", (await _terminal.GetApproval(first.SessionId, default))!.Reference);
        Assert.Equal("BBB222", (await _terminal.GetApproval(second.SessionId, default))!.Reference);

        var serials = _server.Received.Select(m => m.GetProperty("terminal").GetString()).ToList();

        Assert.Equal(new[] { Terminal1, Terminal2 }, serials.OrderBy(s => s));
    }

    [Fact]
    public async Task Two_payments_at_once_get_different_request_ids_and_do_not_mix_up_their_answers()
    {
        var replies = new List<(string Id, string Approval)>();

        _server.OnPayment = request =>
        {
            string id = request.GetProperty("id").GetRawText();

            // The first payment is answered by a later message than the second one.
            lock (replies) replies.Add((id, "A" + replies.Count));

            return replies.Count == 1 ? Array.Empty<string>() : new[] { FakePayableEcrServer.Success(request, approval: "SECOND"), };
        };

        var first = await _terminal.StartPayment(100m, "INV-X", Kiosk1, default);
        var second = await _terminal.StartPayment(200m, "INV-Y", Kiosk2, default);

        Assert.Equal(KioskTerminalPaymentStatus.Approved, await WaitFor(_terminal, second.SessionId, KioskTerminalPaymentStatus.Approved));
        Assert.Equal(KioskTerminalPaymentStatus.Pending, await _terminal.GetStatus(first.SessionId, default));

        var ids = _server.Received.Select(m => m.GetProperty("id").GetInt32()).ToList();

        Assert.Equal(2, ids.Distinct().Count());
    }

    [Fact]
    public async Task A_kiosk_without_its_own_terminal_uses_the_shared_one()
    {
        var terminal = Create(s =>
        {
            s.Terminals.Clear();
            s.Terminals.Add(new PayableEcrTerminal { Serial = Terminal2 }); // no DeviceId: serves every kiosk
        });

        _server.OnPayment = request => new[] { FakePayableEcrServer.Success(request) };

        try
        {
            var session = await terminal.StartPayment(100m, "INV-Z", Guid.NewGuid(), default);

            Assert.Equal(KioskTerminalPaymentStatus.Approved, await WaitFor(terminal, session.SessionId, KioskTerminalPaymentStatus.Approved));
            Assert.Equal(Terminal2, _server.Received.Single().GetProperty("terminal").GetString());
        }
        finally
        {
            terminal.Dispose();
        }
    }

    [Fact]
    public async Task A_kiosk_with_no_terminal_configured_is_refused_clearly()
    {
        var terminal = Create(s => s.Terminals.Clear());

        try
        {
            var error = await Assert.ThrowsAsync<InvalidOperationException>(() => terminal.StartPayment(100m, "INV-N", Kiosk1, default));

            Assert.Contains("No PAYable terminal is set up", error.Message);
        }
        finally
        {
            terminal.Dispose();
        }
    }

    [Fact]
    public async Task A_rejected_token_declines_the_payment_with_a_hint()
    {
        var terminal = Create(token: "wrong-token");

        try
        {
            var session = await terminal.StartPayment(100m, "INV-T", Kiosk1, default);

            Assert.Equal(KioskTerminalPaymentStatus.Declined, await terminal.GetStatus(session.SessionId, default));
            Assert.Contains("token was rejected", await terminal.GetFailureReason(session.SessionId, default));
        }
        finally
        {
            terminal.Dispose();
        }
    }

    [Fact]
    public async Task A_second_connection_with_the_same_pos_name_is_refused()
    {
        _server.OnPayment = request => new[] { FakePayableEcrServer.Success(request) };

        var first = await _terminal.StartPayment(100m, "INV-P1", Kiosk1, default);
        await WaitFor(_terminal, first.SessionId, KioskTerminalPaymentStatus.Approved);

        var duplicate = Create(pos: "TEST-POS"); // same name as the connected one

        try
        {
            var session = await duplicate.StartPayment(100m, "INV-P2", Kiosk1, default);

            Assert.Equal(KioskTerminalPaymentStatus.Declined, await duplicate.GetStatus(session.SessionId, default));
            Assert.Contains("already connected", await duplicate.GetFailureReason(session.SessionId, default));
        }
        finally
        {
            duplicate.Dispose();
        }
    }

    [Fact]
    public async Task A_payment_approved_after_the_kiosk_cancelled_is_still_recorded_as_approved()
    {
        // The card was charged just as the visitor cancelled: the money was taken, so the approval must not be lost.
        var session = await _terminal.StartPayment(500m, "INV-L", Kiosk1, default);

        await WaitUntil(() => _server.Received.Count == 1);
        await _terminal.Cancel(session.SessionId, default);

        Assert.Equal(KioskTerminalPaymentStatus.Cancelled, await _terminal.GetStatus(session.SessionId, default));

        await _server.Push(FakePayableEcrServer.Success(_server.Received.First(), approval: "LATE99"));

        Assert.Equal(KioskTerminalPaymentStatus.Approved, await WaitFor(_terminal, session.SessionId, KioskTerminalPaymentStatus.Approved));
        Assert.Equal("LATE99", (await _terminal.GetApproval(session.SessionId, default))!.Reference);
    }

    [Fact]
    public async Task A_session_the_server_does_not_know_is_never_reported_as_approved()
    {
        Assert.Equal(KioskTerminalPaymentStatus.TimedOut, await _terminal.GetStatus("does-not-exist", default));
    }
}
