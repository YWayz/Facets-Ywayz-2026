using Ardalis.Specification;
using Facets.Core.Participants.Entities;

namespace Facets.Core.Participants.Specs;

/// <summary>
/// Tracking load of a registration with everything needed to issue its signed pass token (A3):
/// the non-cancelled attendance schedules (+ their event dates, for the token expiry) and the pass
/// category (for the token category name). Mirrors the finalisation load used by the online checkout.
/// </summary>
internal sealed class GetRegistrationForPassTokenSpec : Specification<VisitorRegistration>
{
    public GetRegistrationForPassTokenSpec(Guid registrationId)
    {
        Query.Where(w => w.Id == registrationId);

        Query.Include(r => r.VisitorAttendanceSchedules)
             .ThenInclude(s => s.EventDate);

        Query.Include(r => r.PassCategory);

        Query.AsSplitQuery();
    }
}
