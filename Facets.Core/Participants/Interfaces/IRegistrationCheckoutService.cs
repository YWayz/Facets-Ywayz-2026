using Facets.Core.Participants.DTOs;
using Facets.Core.Payments.DTOs;
using Facets.SharedKernal.Responses;

namespace Facets.Core.Participants.Interfaces;

/// <summary>
/// Orchestrates the pending-registration checkout flow (Checkpoint A2, Option A: identity BEFORE
/// payment). Reuses the existing visitor-create, event-registration, document-upload and
/// invoice-create services; adds the pending lifecycle, gateway payment initiation and the idempotent
/// finalisation that marks the invoice paid, confirms the registration and issues the signed pass token.
/// </summary>
public interface IRegistrationCheckoutService
{
    Task<ResponseResult<CheckoutCreatedDto>> CreatePendingCheckout(CreatePendingCheckoutDto model, CancellationToken token);

    /// <summary>
    /// Early check, at the end of the identity step: the same ID/mobile rules the checkout applies (ID already registered with another
    /// mobile number, member pass without a membership), without creating anything.
    /// </summary>
    Task<ResponseResult> CheckIdentityRecords(CheckIdentityDto model, CancellationToken token);

    Task<ResponseResult<PaymentGatewayRedirect>> InitiatePayment(Guid invoiceId, CancellationToken token);

    Task<ResponseResult> FinaliseFromCallback(GatewayCallbackDto model, CancellationToken token);

    /// <summary>
    /// Public poll for the success page: whether the checkout invoice is settled + its registration id.
    /// </summary>
    Task<ResponseResult<CheckoutStatusDto>> GetCheckoutStatus(Guid invoiceId, CancellationToken token);
}
