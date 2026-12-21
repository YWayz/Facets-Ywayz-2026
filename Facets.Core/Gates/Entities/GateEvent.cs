using Facets.SharedKernal.Interfaces;
using Facets.SharedKernal.Models;
using static Facets.SharedKernal.AppEnums;

namespace Facets.Core.Gates.Entities;

/// <summary>
/// Checkpoint C: an append-only record of a single gate entry/exit scan. One row is written for EVERY
/// scan — including signed-token failures (expired/tampered/revoked/not-found/not-valid-today) and the
/// two warn-only outcomes — so the gate screen and later reports have a complete, immutable log. The
/// gate never mutates attendance; it only logs here. The visitor display fields are denormalised from
/// the resolved projection at scan time so the recent-scans list needs no cross-aggregate join and so
/// failure scans (no resolvable registration) still render cleanly.
/// </summary>
public sealed class GateEvent : EntityBase, ICreatedAudit
{
    public DateTimeOffset CreatedOn { get; set; }
    public string? CreatedBy { get; set; }

    /// <summary>The scanned registration; <see cref="Guid.Empty"/> when a failed token could not resolve one.</summary>
    public Guid VisitorRegistrationId { get; private set; }

    /// <summary>The operator's current event (from the logged-in user), used to scope the gate screen queries.</summary>
    public Guid EventId { get; private set; }

    /// <summary>The event date that was scanned for (UTC date, at midnight) — groups a day's scans.</summary>
    public DateTimeOffset ScheduleDate { get; private set; }

    public GateDirection Direction { get; private set; }
    public string GateName { get; private set; } = null!;

    /// <summary>The logged-in user who performed the scan.</summary>
    public Guid OperatorUserId { get; private set; }

    public DateTimeOffset Timestamp { get; private set; }
    public GateScanResult Result { get; private set; }

    /// <summary>Denormalised visitor display name captured at scan time; null for an unresolved scan.</summary>
    public string? VisitorName { get; private set; }

    /// <summary>Denormalised pass category captured at scan time; null for an unresolved scan.</summary>
    public string? PassCategory { get; private set; }

    private GateEvent() { }

    public GateEvent(Guid visitorRegistrationId,
                     Guid eventId,
                     DateTimeOffset scheduleDate,
                     GateDirection direction,
                     string gateName,
                     Guid operatorUserId,
                     DateTimeOffset timestamp,
                     GateScanResult result,
                     string? visitorName,
                     string? passCategory)
    {
        VisitorRegistrationId = visitorRegistrationId;
        EventId = eventId;
        ScheduleDate = scheduleDate;
        Direction = direction;
        GateName = gateName;
        OperatorUserId = operatorUserId;
        Timestamp = timestamp;
        Result = result;
        VisitorName = visitorName;
        PassCategory = passCategory;
    }
}
