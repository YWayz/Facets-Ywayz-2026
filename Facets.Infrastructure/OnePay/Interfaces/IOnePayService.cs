using Facets.Infrastructure.OnePay.DTOs;
using Facets.SharedKernal.Responses;

namespace Facets.Infrastructure.OnePay.Interfaces;

public interface IOnePayService
{
    /// <param name="returnUrlOverride">Where OnePay sends the customer afterwards. Only server code may set it (the redesigned
    /// registration flow); when null the configured <c>OnePaySettings:TransactionRedirectUrl</c> is used, as before.</param>
    Task<ResponseResult<Gateway>> PaymentRequest(PaymentRequestDTO model, CancellationToken cancellationToken, string? returnUrlOverride = null);
}
