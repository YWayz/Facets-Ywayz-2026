namespace Facets.Core.Kiosks.Interfaces;

/// <summary>Lifecycle status of a kiosk card-terminal payment session.</summary>
public enum KioskTerminalPaymentStatus
{
    None = 0,
    Pending,
    Approved,
    Declined,
    TimedOut,
    Cancelled
}

/// <summary>A started kiosk terminal payment session (the handle used to poll/cancel it).</summary>
public sealed record KioskTerminalSession(string SessionId);

/// <summary>What the terminal reported for an approved payment: the approval reference and the end of the card number.</summary>
public sealed record KioskTerminalApproval(string Reference, string? LastFourDigits, string? CardType);

/// <summary>
/// Provider-agnostic abstraction over a physical kiosk card terminal. The dev <c>FakeKioskPaymentTerminal</c> and the real PAYable
/// terminal (<c>PayableEcrKioskTerminal</c>, PAYable ECR over WebSocket) implement it. A site with several kiosks has one terminal
/// per kiosk, so a payment is started for a particular kiosk device.
/// </summary>
public interface IKioskPaymentTerminal
{
    /// <summary>Starts a card payment on the terminal that belongs to the given kiosk, for the given amount and merchant reference.</summary>
    Task<KioskTerminalSession> StartPayment(decimal amount, string reference, Guid? kioskDeviceId, CancellationToken token);

    /// <summary>Returns the current status of a previously started terminal session.</summary>
    Task<KioskTerminalPaymentStatus> GetStatus(string sessionId, CancellationToken token);

    /// <summary>Cancels an in-progress terminal session.</summary>
    Task Cancel(string sessionId, CancellationToken token);

    /// <summary>The approval details of an approved session (null when the terminal does not report them or the session is not approved).</summary>
    Task<KioskTerminalApproval?> GetApproval(string sessionId, CancellationToken token) => Task.FromResult<KioskTerminalApproval?>(null);

    /// <summary>Why a declined session was declined, for the log and for staff (null when unknown).</summary>
    Task<string?> GetFailureReason(string sessionId, CancellationToken token) => Task.FromResult<string?>(null);
}
