using Facets.Core.Common.Interfaces;
using Facets.Core.Gates.DTOs;
using Facets.Core.Gates.Entities;

namespace Facets.Core.Gates.Interfaces;

public interface IGateEventRepository : IBaseRepository
{
    GateEvent Add(GateEvent entity);

    /// <summary>
    /// Counts today's successful (non-failure) In and Out scans for one registration — the inputs to the
    /// warn-only duplicate-entry / exit-without-entry rules.
    /// </summary>
    Task<(int inCount, int outCount)> GetTodaysPresenceCounts(Guid eventId, Guid visitorRegistrationId, DateTimeOffset scheduleDate, CancellationToken token);

    /// <summary>Counts today's successful In and Out scans across the event (optionally one gate) for the counters.</summary>
    Task<(int inCount, int outCount)> GetTodaysCounts(Guid eventId, string? gateName, DateTimeOffset scheduleDate, CancellationToken token);

    /// <summary>Most-recent scans (any outcome) for the event, newest first, optionally filtered to one gate.</summary>
    Task<IReadOnlyList<GateRecentScanDto>> GetRecentScans(Guid eventId, string? gateName, int take, CancellationToken token);
}
