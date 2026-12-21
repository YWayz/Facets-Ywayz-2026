using System.Collections.Concurrent;
using Facets.Core.Kiosks.Interfaces;
using Microsoft.Extensions.Options;

namespace Facets.Infrastructure.Kiosks;

/// <summary>
/// Development/testing kiosk terminal. Performs NO external call and keeps session state in memory
/// (hence registered as a singleton). When <see cref="KioskTerminalSettings.AutoApprove"/> is true
/// every started session is immediately Approved so the full kiosk pay→finalise flow can be exercised
/// locally; otherwise the session stays Pending (use the staff-assist fallback to finalise).
/// </summary>
internal sealed class FakeKioskPaymentTerminal : IKioskPaymentTerminal
{
    private readonly ConcurrentDictionary<string, KioskTerminalPaymentStatus> _sessions = new();
    private readonly KioskTerminalSettings _settings;

    public FakeKioskPaymentTerminal(IOptions<KioskTerminalSettings> settings)
    {
        _settings = settings.Value;
    }

    public Task<KioskTerminalSession> StartPayment(decimal amount, string reference, Guid? kioskDeviceId, CancellationToken token)
    {
        string sessionId = Guid.NewGuid().ToString("N");

        _sessions[sessionId] = _settings.AutoApprove ? KioskTerminalPaymentStatus.Approved : KioskTerminalPaymentStatus.Pending;

        return Task.FromResult(new KioskTerminalSession(sessionId));
    }

    public Task<KioskTerminalPaymentStatus> GetStatus(string sessionId, CancellationToken token)
    {
        var status = _sessions.TryGetValue(sessionId, out var s) ? s : KioskTerminalPaymentStatus.Pending;

        return Task.FromResult(status);
    }

    public Task Cancel(string sessionId, CancellationToken token)
    {
        _sessions[sessionId] = KioskTerminalPaymentStatus.Cancelled;

        return Task.CompletedTask;
    }
}
