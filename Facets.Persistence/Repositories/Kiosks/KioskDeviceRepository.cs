using Ardalis.Specification;
using Ardalis.Specification.EntityFrameworkCore;
using Facets.Core.Kiosks.Entities;
using Facets.Core.Kiosks.Interfaces;
using Facets.SharedKernal.Models;
using Microsoft.EntityFrameworkCore;
using static Facets.SharedKernal.AppEnums;

namespace Facets.Persistence.Repositories.Kiosks;

internal sealed class KioskDeviceRepository : BaseRepository, IKioskDeviceRepository
{
    private readonly DbSet<KioskDevice> _table;

    public KioskDeviceRepository(AppDbContext dbContext) : base(dbContext)
    {
        _table = dbContext.Set<KioskDevice>();
    }

    public KioskDevice Add(KioskDevice entity)
    {
        _table.Add(entity);

        return entity;
    }

    public async Task<KioskDevice?> GetById(Guid id, CancellationToken token, bool asTracking = false)
    {
        var query = asTracking ? _table.AsTracking() : _table;

        return await query.Include(x => x.RegistrationCounter)
                          .FirstOrDefaultAsync(w => w.Id == id, token);
    }

    public async Task<KioskDevice?> GetByProvisioningCodeHash(string provisioningCodeHash, CancellationToken token)
    {
        return await _table.AsTracking()
                           .FirstOrDefaultAsync(w => w.ProvisioningCodeHash == provisioningCodeHash && w.Provisioned == false, token);
    }

    public async Task<KioskDevice?> GetActiveByTokenHash(string tokenHash, CancellationToken token)
    {
        return await _table.Include(x => x.RegistrationCounter)
                           .FirstOrDefaultAsync(w => w.HashedDeviceToken == tokenHash &&
                                                     w.Provisioned == true &&
                                                     w.Status == KioskDeviceStatus.Active,
                                                token);
    }

    public async Task<(IReadOnlyList<TResult> list, int totalRecords)> GetProjectedListBySpec<TResult>(Paginator paginator,
                                                                                                       ISpecification<KioskDevice, TResult> specification,
                                                                                                       CancellationToken token)
    {
        var query = _table.WithSpecification(specification);

        var totalRecords = await query.CountAsync(cancellationToken: token);

        var projectedResult = await query.Skip((paginator.PageNumber - 1) * paginator.PageSize)
                                         .Take(paginator.PageSize)
                                         .ToListAsync(cancellationToken: token);

        return (projectedResult, totalRecords);
    }

    public async Task TouchLastSeen(Guid id, DateTimeOffset at, CancellationToken token)
    {
        // Heartbeat only: a set-based update that skips the audit interceptor and domain-event dispatch.
        await _table.Where(w => w.Id == id)
                    .ExecuteUpdateAsync(s => s.SetProperty(p => p.LastSeenAt, at), token);
    }
}
