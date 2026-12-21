namespace Facets.Core.Participants.DTOs;

/// <summary>Who a signed pass token belongs to, without recording any attendance (used to find a pass to print).</summary>
public sealed record ResolvedPassTokenDto(Guid VisitorId, Guid AttendanceScheduleId);
