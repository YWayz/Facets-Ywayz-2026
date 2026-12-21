using Facets.Core.Security.Dtos;

namespace Facets.Core.Security.Interfaces;

public interface IPassTokenService
{
    string IssuePassToken(PassTokenPayload payload);
    Task<PassTokenValidationResult> ValidatePassToken(string token, CancellationToken token2);
}
