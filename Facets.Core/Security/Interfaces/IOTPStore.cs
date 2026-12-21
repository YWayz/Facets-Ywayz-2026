using Facets.Core.Security.Dtos;
using Facets.SharedKernal.Responses;

namespace Facets.Core.Security.Interfaces;

public interface IOTPStore
{
    Task<ResponseResult<string>> GenerateContactOTP(GenerateContactOTPDto model, CancellationToken cancellationToken);
    Task<ResponseResult<PublicUserAuthenticatedDto>> VerifyContactOTP(VerifyContactOTPDto model, CancellationToken cancellationToken);
}
