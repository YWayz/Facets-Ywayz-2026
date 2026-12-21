using Ardalis.Specification;
using Facets.Core.Participants.Entities;
using Facets.Core.Passes.DTOs;

namespace Facets.Core.Participants.Specs;

/// <summary>
/// Loads the data needed to render a visitor pass document (A3) for a single registration. Only the
/// non-cancelled attendance dates are projected. Status and PassToken are projected so the caller can
/// enforce "Confirmed + has token" before rendering.
/// </summary>
internal sealed class PassDocumentDataSpec : Specification<VisitorRegistration, PassDocumentDataDto>
{
    public PassDocumentDataSpec(Guid registrationId)
    {
        Query.Where(w => w.Id == registrationId);

        Query.Select(s => new PassDocumentDataDto(s.Id,
                                                  s.Event.Name,
                                                  s.Visitor.FirstName,
                                                  s.Visitor.LastName,
                                                  s.PassCategory.Name,
                                                  s.PassToken,
                                                  s.Status,
                                                  s.VisitorAttendanceSchedules
                                                   .Where(a => a.Cancelled == false)
                                                   .OrderBy(a => a.EventDate.Date)
                                                   .Select(a => a.EventDate.Date)
                                                   .ToList(),
                                                  s.Visitor.Country.Name));
    }
}
