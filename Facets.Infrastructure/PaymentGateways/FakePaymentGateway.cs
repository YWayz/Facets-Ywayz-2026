using Facets.Core.Payments.DTOs;
using Facets.Core.Payments.Interfaces;
using Facets.SharedKernal.Interfaces;
using Facets.SharedKernal.Responses;

namespace Facets.Infrastructure.PaymentGateways;

/// <summary>
/// Development/testing gateway. Performs NO external call. Instead it returns a redirect to our own
/// dev fake-gateway endpoint (GET api/public/payments/fake-gateway) which renders Approve/Decline
/// buttons that POST to the real gateway-callback. This lets the entire checkout flow be exercised
/// locally without a live payment provider.
/// </summary>
internal sealed class FakePaymentGateway : IPaymentGateway
{
    private readonly IApplicationContext _applicationContext;

    public FakePaymentGateway(IApplicationContext applicationContext)
    {
        _applicationContext = applicationContext;
    }

    public Task<ResponseResult<PaymentGatewayRedirect>> RequestPayment(PaymentGatewayContext context, CancellationToken token)
    {
        // The fake-gateway endpoint is hosted by our own API, so build the redirect against the API base url.
        string apiBase = _applicationContext.BaseUrl.TrimEnd('/');

        string encodedReturnUrl = Uri.EscapeDataString(context.ReturnUrl);

        string redirectUrl = $"{apiBase}/api/public/payments/fake-gateway?invoiceId={context.InvoiceId}&returnUrl={encodedReturnUrl}";

        return Task.FromResult(new ResponseResult<PaymentGatewayRedirect>(new PaymentGatewayRedirect(redirectUrl)));
    }
}
