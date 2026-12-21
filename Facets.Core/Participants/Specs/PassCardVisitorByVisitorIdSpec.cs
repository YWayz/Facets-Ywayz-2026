using Ardalis.Specification;
using Facets.Core.Participants.DTOs;
using Facets.Core.Participants.Entities;
using static Facets.SharedKernal.AppEnums;

namespace Facets.Core.Participants.Specs;

/// <summary>The data on the printed counter pass for one visitor and event day. A visitor without a photo still gets a pass (the picture area shows a silhouette).</summary>
internal sealed class PassCardVisitorByVisitorIdSpec : Specification<VisitorAttendanceSchedule, PassCardVisitorDto>
{
    public PassCardVisitorByVisitorIdSpec(Guid visitorId, Guid eventDateId, Guid eventId)
    {
        Query.Where(vts => vts.VisitorRegistration.VisitorId == visitorId &&
                           vts.VisitorRegistration.EventId == eventId &&
                           vts.EventDateId == eventDateId &&
                           vts.VisitorRegistration.RegistrationCancelled == false);

        Query.Select(s => new PassCardVisitorDto
        (
            s.VisitorRegistration.Event.Name,
            s.VisitorRegistration.Visitor.FirstName,
            s.VisitorRegistration.Visitor.LastName,
            s.VisitorRegistration.Visitor.CompanyName,
            s.VisitorRegistration.Visitor.Country.Name,
            s.VisitorRegistration.Visitor.VisitorIdentityType,
            s.VisitorRegistration.Visitor.NICNumber,
            s.VisitorRegistration.Visitor.PassportNumber,
            s.VisitorRegistration.PassCategory.Name,
            s.VisitorRegistration.PassCategory.Color,
            s.EventDate.Date,
            s.VisitorRegistration.VisitorAttendanceSchedules.Where(x => x.Cancelled == false).OrderBy(x => x.EventDate.Date).Select(x => x.EventDate.Date).ToList(),
            s.VisitorRegistration.Visitor.VisitorReference,
            s.VisitorRegistration.Visitor.Documents.Where(d => d.IsDeleted == false && d.AttachmentType == AttachmentType.ProfileImage)
                                                    .OrderByDescending(d => d.CreatedOn)
                                                    .Select(d => d.AttachmentURL)
                                                    .FirstOrDefault()
        ));
    }
}
