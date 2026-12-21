using Facets.Core.Payments.DTOs;
using Facets.Core.Payments.Interfaces;
using Facets.Infrastructure.OnePay.DTOs;
using Facets.Infrastructure.OnePay.Interfaces;
using Facets.SharedKernal.Responses;

namespace Facets.Infrastructure.PaymentGateways;

/// <summary>
/// Adapts the existing <see cref="IOnePayService"/> to the provider-agnostic <see cref="IPaymentGateway"/>.
/// Delegates entirely to OnePay; does NOT modify IOnePayService/OnePayService in any way.
/// </summary>
internal sealed class OnePayGatewayAdapter : IPaymentGateway
{
    private readonly IOnePayService _onePayService;

    public OnePayGatewayAdapter(IOnePayService onePayService)
    {
        _onePayService = onePayService;
    }

    public async Task<ResponseResult<PaymentGatewayRedirect>> RequestPayment(PaymentGatewayContext context, CancellationToken token)
    {
        // OnePay derives all of its request fields from the invoice itself, so only the invoice id is mapped.
        // The redesigned flow lands on its own payment-success page (the configured TransactionRedirectUrl is the legacy page).
        var response = await _onePayService.PaymentRequest(new PaymentRequestDTO(context.InvoiceId), token, context.ReturnUrl);

        if (response.Success is false) return new(response.Errors);

        return new(new PaymentGatewayRedirect(response.Data!.RedirectURL ?? string.Empty));
    }
}
