using Facets.Core.Participants.DTOs;
using Facets.Core.Participants.Filters;
using Facets.Core.Passes.DTOs;
using Facets.SharedKernal.Models;
using Facets.SharedKernal.Responses;

namespace Facets.Core.Participants.Interfaces;

public interface IEventVisitorService
{
    Task<ResponseResult<IReadOnlyList<Attendee>>> GetEventVisitors(Guid eventDateId, Paginator paginator, AttendeesFilter filter, CancellationToken token);
    Task<ResponseResult<VisitorPassTemplateDto>> GetVisitorPassGenerationTemplate(Guid eventId, Guid visitorId, Guid eventDateId, CancellationToken token);

    /// <summary>The data for the printed counter pass (92 x 140 mm badge). Records "pass generated" in the visitor's activity, like the template call.</summary>
    Task<ResponseResult<VisitorPassCardDto>> GetVisitorPassCard(Guid eventId, Guid visitorId, Guid eventDateId, CancellationToken token);
    Task<ResponseResult<QRVerifiedVisitorDto>> VerifyPavilionPass(VisitorPavilionPassVerificationDto model, CancellationToken token);
    Task<ResponseResult<PassVerificationResultDto>> VerifyPassToken(VerifyPassTokenDto model, CancellationToken token);
    Task<ResponseResult<ResolvedPassTokenDto>> ResolvePassToken(VerifyPassTokenDto model, CancellationToken token);

    /// <summary>
    /// C (gate): resolves the visitor display/photo projection for a registration whose signed pass
    /// token has already validated, together with today's-schedule validity — but WITHOUT mutating
    /// attendance (the gate logs its own GateEvent instead). Reuses the exact same QRVerifiedVisitorSpec
    /// projection as the verify-token path. Returns <c>Valid</c> + the projection, <c>NotValidToday</c>
    /// when the registration has no schedule for the current date, or <c>NotFound</c> when the projection
    /// cannot be resolved for the current event.
    /// </summary>
    Task<ResponseResult<PassVerificationResultDto>> ResolveVerifiedVisitorForGate(Guid registrationId, Guid visitorId, CancellationToken token);

    /// <summary>
    /// Ensures the registration has a signed pass token (issuing and persisting one when missing) and
    /// returns it, so the counter/admin printed pass QR can encode the signed token instead of plain
    /// JSON (A3). Returns NotFound when the registration does not exist.
    /// </summary>
    Task<ResponseResult<string>> EnsurePassToken(Guid registrationId, CancellationToken token);

    /// <summary>
    /// Same as <see cref="EnsurePassToken"/>, located through one of the registration's attendance
    /// schedules. The counter pass-print screen only has the schedule id.
    /// </summary>
    Task<ResponseResult<string>> EnsurePassTokenForAttendanceSchedule(Guid attendanceScheduleId, CancellationToken token);
}
