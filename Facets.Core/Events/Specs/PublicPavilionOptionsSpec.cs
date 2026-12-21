using Ardalis.Specification;
using Facets.Core.Events.DTOs;
using Facets.Core.Events.Entities;
using static Facets.SharedKernal.AppEnums;

namespace Facets.Core.Events.Specs;

/// <summary>The active pavilions of an event that have a rate for the given pass type, with their sessions and the seats left in each.</summary>
internal sealed class PublicPavilionOptionsSpec : Specification<Pavilion, PublicPavilionOptionDto>
{
    public PublicPavilionOptionsSpec(Guid eventId, Guid passCategoryId)
    {
        Query.Where(w => w.EventId == eventId
                         && w.Status == PavilionStatus.Active
                         && w.PassCategoryPavilionSettings.Any(a => a.PassCategoryId == passCategoryId))
             .OrderBy(o => o.Name);

        Query.Select(e => new PublicPavilionOptionDto(
            e.Id,
            e.Name,
            e.PassCategoryPavilionSettings.Where(s => s.PassCategoryId == passCategoryId).Select(s => s.PavilionRate).FirstOrDefault(),
            e.PavilionSessions.OrderBy(s => s.EventDate.Date).ThenBy(s => s.StartTime)
                              .Select(s => new PublicPavilionSessionDto(s.Id,
                                                                        s.EventDateId,
                                                                        s.EventDate.Date,
                                                                        s.StartTime,
                                                                        s.EndTime,
                                                                        s.AllowedVisitorCount - s.VisitorPavilionSessionAttendanceSchedules.Count(a => a.Cancelled == false)))
                              .ToList()));
    }
}
