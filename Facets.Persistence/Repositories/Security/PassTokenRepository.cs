using Facets.Core.Security.Entities;
using Facets.Core.Security.Interfaces;
using Microsoft.EntityFrameworkCore;

namespace Facets.Persistence.Repositories.Security;

internal sealed class PassTokenRepository : BaseRepository, IPassTokenRepository
{
    private readonly DbSet<PassToken> _table;

    public PassTokenRepository(AppDbContext dbContext) : base(dbContext)
    {
        _table = dbContext.Set<PassToken>();
    }

    public PassToken Add(PassToken entity)
    {
        _table.Add(entity);

        return entity;
    }

    public async Task<bool> IsRevoked(string jti)
    {
        return await _table.AnyAsync(w => w.Jti == jti && w.Revoked == true);
    }

    public async Task<PassToken?> GetByJti(string jti)
    {
        return await _table.AsTracking()
                           .Where(w => w.Jti == jti)
                           .FirstOrDefaultAsync();
    }
}
