using Facets.Core.Security.Entities;

namespace Facets.Core.Security.Interfaces;

public interface IPassTokenRepository
{
    PassToken Add(PassToken entity);
    Task<bool> IsRevoked(string jti);
    Task<PassToken?> GetByJti(string jti);
}
