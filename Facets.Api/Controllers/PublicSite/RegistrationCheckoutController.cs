using Facets.Core.Participants.DTOs;
using Facets.Core.Participants.Interfaces;
using Facets.Core.Payments.DTOs;
using Facets.Core.Security.AuthPolicies;
using Facets.SharedKernal.Responses;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace Facets.Api.Controllers.PublicSite;

/// <summary>
/// Pending-registration checkout (Checkpoint A2, Option A: identity BEFORE payment). Additive;
/// requires the verified-contact public-site JWT (from A1's /otp-manager/contact/verify).
/// </summary>
[Route($"api/{APIConstants.APIGroup.Public}/registrations/checkout")]
[Authorize(policy: ApplicationAuthPolicy.PublicSiteUser)]
public sealed class RegistrationCheckoutController : PublicAppControllerBase
{
    private readonly IRegistrationCheckoutService _registrationCheckoutService;
    private readonly IPublicOwnershipService _ownership;

    public RegistrationCheckoutController(IRegistrationCheckoutService registrationCheckoutService, IPublicOwnershipService ownership)
    {
        _registrationCheckoutService = registrationCheckoutService;
        _ownership = ownership;
    }

    [HttpPost]
    [EnableRateLimiting("checkout")]
    [ProducesResponseType(typeof(ResponseResult<CheckoutCreatedDto>), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ErrorResponse), StatusCodes.Status400BadRequest)]
    public async Task<ActionResult> CreateCheckout([FromForm] CreatePendingCheckoutDto model)
    {
        // The contact-OTP token carries the verified mobile number as its name claim. Always overwrite
        // whatever the client may have posted - this value must come from the token only.
        model.VerifiedMobileNumber = User.FindFirst("name")?.Value
                                     ?? User.FindFirst(System.Security.Claims.ClaimTypes.Name)?.Value;

        var response = await _registrationCheckoutService.CreatePendingCheckout(model, CancellationToken.None);

        return response.Success ? Created(string.Empty, response) : UnsuccessfullResponse(response);
    }

    /// <summary>
    /// Early identity check, at the end of the identity step and before payment: the same ID / mobile rules the checkout applies.
    /// Creates nothing. Answers with the checkout's own error text so the visitor is told straight away.
    /// </summary>
    [HttpPost("identity-check")]
    [EnableRateLimiting("checkout")]
    [ProducesResponseType(typeof(ResponseResult), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ErrorResponse), StatusCodes.Status400BadRequest)]
    public async Task<ActionResult> CheckIdentity([FromBody] CheckIdentityDto model)
    {
        model.VerifiedMobileNumber = User.FindFirst("name")?.Value
                                     ?? User.FindFirst(System.Security.Claims.ClaimTypes.Name)?.Value;

        var response = await _registrationCheckoutService.CheckIdentityRecords(model, CancellationToken.None);

        return response.Success ? Ok(response) : UnsuccessfullResponse(response);
    }

    [HttpGet("{invoiceId}/status")]
    [ProducesResponseType(typeof(ResponseResult<CheckoutStatusDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ErrorResponse), StatusCodes.Status404NotFound)]
    public async Task<ActionResult> GetStatus([FromRoute] Guid invoiceId, CancellationToken token)
    {
        if (await _ownership.OwnsInvoice(invoiceId, VerifiedIdentity, token) is false) return InvoiceNotFound(invoiceId);

        var response = await _registrationCheckoutService.GetCheckoutStatus(invoiceId, token);

        return response.Success ? Ok(response) : UnsuccessfullResponse(response);
    }

    [HttpPost("{invoiceId}/pay")]
    [ProducesResponseType(typeof(ResponseResult<PaymentGatewayRedirect>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ErrorResponse), StatusCodes.Status400BadRequest)]
    public async Task<ActionResult> InitiatePayment([FromRoute] Guid invoiceId)
    {
        // Only the visitor who owns the invoice can start its payment.
        if (await _ownership.OwnsInvoice(invoiceId, VerifiedIdentity, CancellationToken.None) is false) return InvoiceNotFound(invoiceId);

        var response = await _registrationCheckoutService.InitiatePayment(invoiceId, CancellationToken.None);

        return response.Success ? Ok(response) : UnsuccessfullResponse(response);
    }

    // Answer exactly like "no such invoice" so invoice ids cannot be probed.
    private ActionResult InvoiceNotFound(Guid invoiceId) =>
        UnsuccessfullResponse(new ResponseResult<CheckoutStatusDto>(new Facets.SharedKernal.Exceptions.NotFoundException(nameof(invoiceId), "Invoice", invoiceId)));
}
