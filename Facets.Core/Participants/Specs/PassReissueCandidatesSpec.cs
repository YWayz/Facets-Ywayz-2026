using Ardalis.Specification;
using Facets.Core.Participants.Entities;
using static Facets.SharedKernal.AppEnums;

namespace Facets.Core.Participants.Specs;

/// <summary>
/// The registrations whose pass email is to be re-sent: confirmed, not cancelled, of the given pass types, for the event. Loaded with what the
/// email needs (the visitor, the pass category and the attendance days).
/// </summary>
internal sealed class PassReissueCandidatesSpec : Specification<VisitorRegistration>
{
    public PassReissueCandidatesSpec(Guid eventId,
                                     IReadOnlyCollection<PassCategoryType> passCategoryTypes,
                                     bool onlyWithoutPassToken,
                                     IReadOnlyCollection<Guid>? registrationIds)
    {
        Query.Where(r => r.EventId == eventId
                      && r.Status == RegistrationStatus.Confirmed
                      && r.RegistrationCancelled == false
                      && passCategoryTypes.Contains(r.PassCategory.PassCategoryType));

        if (onlyWithoutPassToken) Query.Where(r => r.PassToken == null);

        if (registrationIds is { Count: > 0 }) Query.Where(r => registrationIds.Contains(r.Id));

        Query.Include(r => r.Visitor);
        Query.Include(r => r.PassCategory);
        Query.Include(r => r.VisitorAttendanceSchedules).ThenInclude(s => s.EventDate);

        Query.OrderBy(r => r.CreatedOn);

        Query.AsSplitQuery();
    }
}
