using Facets.Core.Participants.DTOs;
using Facets.SharedKernal.Responses;

namespace Facets.Core.Participants.Interfaces;

/// <summary>
/// Idempotent checkout finaliser keyed on the invoice: constructs the Payment (invoice.MarkAsPaid),
/// confirms the registration, issues + stores the signed pass token, and lets the single save dispatch
/// the completion email/SMS. Extracted from the A2 RegistrationCheckoutService so the B1 kiosk flow can
/// reuse exactly the same finalisation without duplicating it. A repeat call is a no-op once the invoice
/// is Paid or the pass token has been issued.
/// </summary>
public interface ICheckoutFinalisationService
{
    Task<ResponseResult> Finalise(CheckoutFinalisationContext context, CancellationToken token);
}
