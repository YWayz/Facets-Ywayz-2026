using Facets.Core.Gates.DTOs;
using Facets.Core.Gates.Entities;
using Facets.Core.Gates.Interfaces;
using Microsoft.EntityFrameworkCore;
using static Facets.SharedKernal.AppEnums;

namespace Facets.Persistence.Repositories.Gates;

internal sealed class GateEventRepository : BaseRepository, IGateEventRepository
{
    private readonly DbSet<GateEvent> _table;

    public GateEventRepository(AppDbContext dbContext) : base(dbContext)
    {
        _table = dbContext.Set<GateEvent>();
    }

    public GateEvent Add(GateEvent entity)
    {
        _table.Add(entity);

        return entity;
    }

    public async Task<(int inCount, int outCount)> GetTodaysPresenceCounts(Guid eventId, Guid visitorRegistrationId, DateTimeOffset scheduleDate, CancellationToken token)
    {
        var query = _table.Where(g => g.EventId == eventId &&
                                      g.VisitorRegistrationId == visitorRegistrationId &&
                                      g.ScheduleDate == scheduleDate &&
                                      (g.Result == GateScanResult.Valid ||
                                       g.Result == GateScanResult.DuplicateEntryWarning ||
                                       g.Result == GateScanResult.ExitWithoutEntryWarning));

        int inCount = await query.CountAsync(g => g.Direction == GateDirection.In, token);
        int outCount = await query.CountAsync(g => g.Direction == GateDirection.Out, token);

        return (inCount, outCount);
    }

    public async Task<(int inCount, int outCount)> GetTodaysCounts(Guid eventId, string? gateName, DateTimeOffset scheduleDate, CancellationToken token)
    {
        var query = _table.Where(g => g.EventId == eventId &&
                                      g.ScheduleDate == scheduleDate &&
                                      (gateName == null || g.GateName == gateName) &&
                                      (g.Result == GateScanResult.Valid ||
                                       g.Result == GateScanResult.DuplicateEntryWarning ||
                                       g.Result == GateScanResult.ExitWithoutEntryWarning));

        int inCount = await query.CountAsync(g => g.Direction == GateDirection.In, token);
        int outCount = await query.CountAsync(g => g.Direction == GateDirection.Out, token);

        return (inCount, outCount);
    }

    public async Task<IReadOnlyList<GateRecentScanDto>> GetRecentScans(Guid eventId, string? gateName, int take, CancellationToken token)
    {
        return await _table.Where(g => g.EventId == eventId && (gateName == null || g.GateName == gateName))
                           .OrderByDescending(g => g.Timestamp)
                           .Take(take)
                           .Select(g => new GateRecentScanDto(g.Id,
                                                              g.Timestamp,
                                                              g.Direction,
                                                              g.GateName,
                                                              g.Result,
                                                              g.VisitorName,
                                                              g.PassCategory))
                           .ToListAsync(token);
    }
}
