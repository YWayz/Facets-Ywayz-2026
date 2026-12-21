using Ardalis.Specification;
using Facets.Core.Participants.Entities;

namespace Facets.Core.Participants.Specs;

/// <summary>
/// Same load as <see cref="GetRegistrationForPassTokenSpec"/>, but located through one of the
/// registration's attendance schedules (the counter pass screen only knows the schedule id).
/// </summary>
internal sealed class GetRegistrationForPassTokenByScheduleSpec : Specification<VisitorRegistration>
{
    public GetRegistrationForPassTokenByScheduleSpec(Guid attendanceScheduleId)
    {
        Query.Where(w => w.VisitorAttendanceSchedules.Any(s => s.Id == attendanceScheduleId));

        Query.Include(r => r.VisitorAttendanceSchedules)
             .ThenInclude(s => s.EventDate);

        Query.Include(r => r.PassCategory);

        Query.AsSplitQuery();
    }
}
