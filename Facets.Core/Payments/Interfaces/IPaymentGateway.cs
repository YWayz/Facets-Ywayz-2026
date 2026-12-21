using Facets.Core.Payments.DTOs;
using Facets.SharedKernal.Responses;

namespace Facets.Core.Payments.Interfaces;

/// <summary>
/// Provider-agnostic payment gateway abstraction. Implementations live in Facets.Infrastructure
/// (OnePay adapter, PAYable, and a dev Fake gateway). The concrete implementation that backs this
/// interface is selected at registration time by the "PaymentGateway:Provider" setting.
/// </summary>
public interface IPaymentGateway
{
    Task<ResponseResult<PaymentGatewayRedirect>> RequestPayment(PaymentGatewayContext context, CancellationToken token);
}
