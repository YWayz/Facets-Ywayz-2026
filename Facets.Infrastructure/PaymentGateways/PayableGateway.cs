using Facets.Core.Payments.DTOs;
using Facets.Core.Payments.Interfaces;
using Facets.SharedKernal.Exceptions;
using Facets.SharedKernal.Responses;
using Microsoft.Extensions.Options;

namespace Facets.Infrastructure.PaymentGateways;

/// <summary>
/// PAYable gateway integration.
/// <para>
/// STUB: the PAYable API documentation and credentials are not yet available, so this
/// implementation intentionally fails fast. When the docs arrive, wire the request body + signing
/// (hash/check-value) and the HTTP call using the injected <see cref="HttpClient"/> (already
/// registered as a typed client mirroring OnePay) and <see cref="PayableSettings"/>.
/// </para>
/// <para>What is still needed to complete this:</para>
/// <list type="bullet">
///   <item><description>PAYable payment-request endpoint + request payload schema.</description></item>
///   <item><description>The signing / hash (check-value) algorithm and which fields feed it.</description></item>
///   <item><description>Return/notification URL contract so the callback can be mapped to
///   <c>api/public/payments/gateway-callback</c>.</description></item>
///   <item><description>Credentials (AppId/Secret/salt) supplied via secrets, not committed.</description></item>
/// </list>
/// </summary>
internal sealed class PayableGateway : IPaymentGateway
{
    private readonly HttpClient _httpClient;
    private readonly PayableSettings _settings;

    public PayableGateway(HttpClient httpClient, IOptions<PayableSettings> settings)
    {
        _httpClient = httpClient;
        _settings = settings.Value;
    }

    public Task<ResponseResult<PaymentGatewayRedirect>> RequestPayment(PaymentGatewayContext context, CancellationToken token)
    {
        // TODO(PAYable): build the request body from `context` + `_settings`, compute the required
        // hash/check-value, POST to the PAYable payment-request endpoint via `_httpClient`, and map
        // the hosted-payment redirect url into a PaymentGatewayRedirect. Until the docs/credentials
        // are available this provider fails fast so it is never silently selected in production.
        return Task.FromResult(
            new ResponseResult<PaymentGatewayRedirect>(
                new OperationFailedException("PAYable", "PAYable gateway is not configured yet")));
    }
}
