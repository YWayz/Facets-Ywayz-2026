using Facets.Core.Kiosks.DTOs;
using Facets.SharedKernal.Responses;

namespace Facets.Core.Kiosks.Interfaces;

public interface IKioskRegistrationService
{
    /// <summary>
    /// Creates a walk-in registration (NO OTP). The invoice is attributed to the device's counter
    /// (InvoicedOnSite=true). A free pass finalises immediately; otherwise the registration is created
    /// Pending and finalised only once payment is confirmed.
    /// </summary>
    Task<ResponseResult<KioskRegistrationCreatedDto>> CreateRegistration(KioskDeviceContext context, KioskWalkInRegistrationDto model, CancellationToken token);

    /// <summary>Starts a card-terminal payment for a pending kiosk registration's invoice.</summary>
    Task<ResponseResult<KioskTerminalSessionDto>> StartTerminalPayment(KioskDeviceContext context, Guid invoiceId, CancellationToken token);

    /// <summary>
    /// Polls a terminal session; when the terminal reports Approved, finalises the registration
    /// (onsite card payment) and issues the signed pass token.
    /// </summary>
    Task<ResponseResult<KioskTerminalStatusDto>> PollTerminalPayment(KioskDeviceContext context, Guid invoiceId, string sessionId, CancellationToken token);

    /// <summary>Cancels an in-progress terminal session.</summary>
    Task<ResponseResult> CancelTerminalPayment(KioskDeviceContext context, string sessionId, CancellationToken token);

    /// <summary>
    /// Staff-assist fallback: finalises a pending kiosk registration using a manually entered approval
    /// reference (mirrors the counter MakePaymentOnsite ReferenceNumber flow). Returns the printable
    /// pass view so the kiosk can render/print the badge on finalisation.
    /// </summary>
    Task<ResponseResult<KioskStaffAssistResultDto>> StaffAssistFinalise(KioskDeviceContext context, Guid invoiceId, KioskStaffAssistPaymentDto model, CancellationToken token);
}
