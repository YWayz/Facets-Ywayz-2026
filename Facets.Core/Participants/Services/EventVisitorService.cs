using Facets.Core.Common;
using Facets.Core.Common.Interfaces;
using Facets.Core.Events.Interfaces;
using Facets.Core.Participants.DTOs;
using Facets.Core.Participants.Filters;
using Facets.Core.Participants.Interfaces;
using Facets.Core.Participants.Specs;
using Facets.Core.Passes.DTOs;
using Facets.Core.Passes.Filters;
using Facets.Core.Passes.Interfaces;
using Facets.Core.Participants.Entities;
using Facets.Core.Security.Dtos;
using Facets.Core.Security.Interfaces;
using Facets.Core.Visitors.Entities;
using Facets.Core.Visitors.Interfaces;
using Facets.SharedKernal;
using Facets.SharedKernal.Exceptions;
using Facets.SharedKernal.Extensions;
using Facets.SharedKernal.Helpers;
using Facets.SharedKernal.Interfaces;
using Facets.SharedKernal.Models;
using Facets.SharedKernal.Responses;
using Microsoft.Extensions.Options;
using System.Text;
using static Facets.SharedKernal.AppEnums;

namespace Facets.Core.Participants.Services;

internal sealed class EventVisitorService : IEventVisitorService
{
    private readonly IEventVisitorRepository _eventVisitorRepository;
    private readonly IPassTemplateService _passTemplateService;
    private readonly IVisitorRegistrationRepository _visitorRegistrationRepository;
    private readonly IEventService _eventService;
    private readonly IFileRespository _fileRespository;
    private readonly IVisitorRegistrationService _visitorRegistrationService;
    private readonly IEventRepository _eventRepository;
    private readonly IApplicationContext _applicationContext;
    private readonly IVisitorService _visitorService;
    private readonly ILoggedInUserService _loggedInUser;
    private readonly IPassTokenService _passTokenService;

    public EventVisitorService(IEventVisitorRepository eventVisitorRepository,
                               ILoggedInUserService loggedInUser,
                               IPassTemplateService passTemplateService,
                               IVisitorRegistrationRepository visitorRegistrationRepository,
                               IEventService eventService,
                               IVisitorService visitorService,
                               IApplicationContext applicationContext,
                               IFileRespository fileRespository,
                               IVisitorRegistrationService visitorRegistrationService,
                               IEventRepository eventRepository,
                               IPassTokenService passTokenService)
    {
        _eventVisitorRepository = eventVisitorRepository;
        _passTemplateService = passTemplateService;
        _visitorRegistrationRepository = visitorRegistrationRepository;
        _eventService = eventService;
        _visitorService = visitorService;
        _fileRespository = fileRespository;
        _visitorRegistrationService = visitorRegistrationService;
        _eventRepository = eventRepository;
        _applicationContext = applicationContext;
        _loggedInUser = loggedInUser;
        _passTokenService = passTokenService;
    }

    public async Task<ResponseResult<IReadOnlyList<Attendee>>> GetEventVisitors(Guid eventDateId, Paginator paginator, AttendeesFilter filter, CancellationToken token)
    {
        var eventPayLaterResponse = await _eventService.IsEventMarkedAsPayLaterForOnlineRegistration(_loggedInUser.FacetsEventId, token);

        var onSitePayingModeResponse = await _eventService.GetEventOnSitePaymentModeSpec(_loggedInUser.FacetsEventId, token);

        var (list, totalRecords) = await _eventVisitorRepository
                                         .GetProjectedListBySpec(paginator, new EventVisitorFilterSpec(eventDateId,
                                                                                                       _loggedInUser.FacetsEventId,
                                                                                                       filter,
                                                                                                       eventPayLaterResponse.Data!,
                                                                                                       onSitePayingModeResponse.Data!),
                                                                 token);
        return new(list, totalRecords);
    }

    public async Task<ResponseResult<VisitorPassCardDto>> GetVisitorPassCard(Guid eventId, Guid visitorId, Guid eventDateId, CancellationToken token)
    {
        var visitor = await _eventVisitorRepository.GetPassTemplateVisitorBySpec(new PassCardVisitorByVisitorIdSpec(visitorId, eventDateId, eventId), token);

        if (visitor is null)
            return new(new OperationFailedException("Visitor", "This visitor is not registered for the selected day"));

        // A photo that cannot be opened (not stored, or kept elsewhere) must not stop the pass: the pass shows a silhouette instead.
        string? photo = null;

        if (string.IsNullOrWhiteSpace(visitor.ProfileImage) is false)
        {
            var imageResponse = await _fileRespository.DownloadAsStream(AppConstants.BlobStorage.ContainerName.VisitorDocuments, visitor.ProfileImage, token);

            if (imageResponse.Success)
            {
                try { photo = ImageHelper.GetPassPhotoAsDataUrl(imageResponse.Data!); }
                catch (Exception) { /* a file that is not a readable picture: the pass shows the silhouette */ }
            }
        }

        bool isNic = visitor.VisitorIdentityType == VisitorIdentityType.NIC;
        string generatedOn = DateTimeOffset.UtcNow.GetLocalTime(AppConstants.SriLankaTimeZone).ToString("dd-MMM-yyyy, HH:mm");

        _visitorService.AddVisitorActivity(new VisitorActivity(eventId, visitorId,
                                                               $"{generatedOn} - Generated pass for {visitor.PassDate.ToApplicationDateFormat()}",
                                                               VisitorActivityType.PassGenerated));

        await _eventVisitorRepository.SaveChangesAsync(token);

        return new(new VisitorPassCardDto(visitor.EventName,
                                          $"{visitor.FirstName} {visitor.LastName}".Trim().ToUpperInvariant(),
                                          visitor.CompanyName,
                                          visitor.CountryName,
                                          isNic ? "NIC" : "Passport",
                                          (isNic ? visitor.NICNumber : visitor.PassportNumber) ?? string.Empty,
                                          visitor.PassCategoryName,
                                          visitor.PassCategoryColor,
                                          visitor.PassDate,
                                          visitor.ValidDays,
                                          visitor.VisitorReference,
                                          generatedOn,
                                          photo));
    }

    public async Task<ResponseResult<VisitorPassTemplateDto>> GetVisitorPassGenerationTemplate(Guid eventId, Guid visitorId, Guid eventDateId, CancellationToken token)
    {
        var template = await _passTemplateService.GetPassTemplates(new Paginator(), eventId, new PassTemplateFilter(PassType.Visitor), token);

        if (template.TotalRecordCount is 0)
            return new(new OperationFailedException("Visitor Pass Template", "No Pass template available for current event"));

        var passVisitor = await _eventVisitorRepository
                                .GetPassTemplateVisitorBySpec(new PassTemplateVisitorByVisitorIdSpec(visitorId, eventDateId, eventId),
                                                              token);

        if (passVisitor is null)
            return new(new OperationFailedException("Visitor", "This visitor is not registered for the selected day"));

        // A photo that cannot be opened (not stored, or kept on another storage account) must not stop the pass: it is drawn with the
        // template's placeholder picture and the photo can be fixed afterwards.
        var imageResponse = await _fileRespository.DownloadAsStream(AppConstants.BlobStorage.ContainerName.VisitorDocuments, passVisitor.ProfileImage, token);

        var templateData = template.Data!.First();

        StringBuilder templateBuilder = new(templateData.TemplateText);

        string templateText = templateBuilder.Replace("Event Name", passVisitor.EventName.ToUpper())
                                             .Replace("First Name", passVisitor.FirstName.ToUpper())
                                             .Replace("Last Name", passVisitor.LastName.ToUpper())
                                             .Replace("NIC Number/ Passport Number", passVisitor.VisitorIdentityType ==
                                                                                     VisitorIdentityType.NIC ?
                                                                                     passVisitor.NICNumber!.ToUpper() :
                                                                                     passVisitor.PassportNumber!.ToUpper())
                                             .Replace("Mobile Number", passVisitor.MobileNumber.ToUpper())
                                             .Replace("Pass Generated Date & Time", passVisitor.PassGeneratedDateTime)
                                             .Replace("Pass Date", passVisitor.PassDate.GetLocalTime
                                                                   (AppConstants.SriLankaTimeZone).ToApplicationDateFormat())
                                             .Replace("Pass Rate", passVisitor.PassRate.ToString("F"))
                                             .Replace("Country", passVisitor.CountryName.ToUpper())
                                             .Replace("Company", passVisitor.CompanyName?.ToUpper())
                                             .Replace($"{_applicationContext.FEUrl}assets/images/user-profile.png", imageResponse.Success
                                                                                                                     ? ImageHelper.GetThumbnailAsBase64(imageResponse.Data!)
                                                                                                                     : $"{_applicationContext.FEUrl}assets/images/user-profile.png")
                                             .ToString();

        var fullName = passVisitor.FirstName.ToUpper() + " " + passVisitor.LastName.ToUpper();

        await AddVisitorActivity(eventId, visitorId, passVisitor);

        return new ResponseResult<VisitorPassTemplateDto>(new VisitorPassTemplateDto(templateData.Width, templateData.Height, templateText, passVisitor.PassCategoryColor, passVisitor.PassCategoryName.ToUpper(), passVisitor.ProfileImage, fullName));

        async Task AddVisitorActivity(Guid eventId, Guid visitorId, PassTemplateVisitorDto passVisitor)
        {
            string description = $"{passVisitor.PassGeneratedDateTime} - Generated pass for {passVisitor.PassDate.ToApplicationDateFormat()}";

            VisitorActivity activity = new(eventId, visitorId, description, VisitorActivityType.PassGenerated);

            _visitorService.AddVisitorActivity(activity);

            await _eventVisitorRepository.SaveChangesAsync(token);
        }
    }

    public async Task<ResponseResult<PassVerificationResultDto>> VerifyPassToken(VerifyPassTokenDto model, CancellationToken token)
    {
        var result = await _passTokenService.ValidatePassToken(model.Token, token);

        if (result.Status != PassVerificationStatus.Valid)
            return new(new PassVerificationResultDto(result.Status, null));

        // A genuine pass used on a day the visitor is not registered for must say so, not "not found".
        var today = await _visitorRegistrationService.GetVisitorRegistrationByCurrentDate(result.VisitorId, DateTimeOffset.UtcNow, token);

        if (today.Success is false) return new(new PassVerificationResultDto(PassVerificationStatus.NotValidToday, null));

        var verificationModel = new VisitorPassVerificationDto(result.ScheduleIds.FirstOrDefault(), result.VisitorId);

        var verifyResponse = await VerifyPassInternal(verificationModel, token);

        if (verifyResponse.Success is false)
        {
            bool isNotValidToday = verifyResponse.Errors
                                                 .SelectMany(e => e.Value)
                                                 .Any(m => m.Contains("no registration for current date", StringComparison.OrdinalIgnoreCase));

            var status = isNotValidToday ? PassVerificationStatus.NotValidToday : PassVerificationStatus.NotFound;

            return new(new PassVerificationResultDto(status, null));
        }

        return new(new PassVerificationResultDto(PassVerificationStatus.Valid, verifyResponse.Data));
    }

    public async Task<ResponseResult<ResolvedPassTokenDto>> ResolvePassToken(VerifyPassTokenDto model, CancellationToken token)
    {
        var result = await _passTokenService.ValidatePassToken(model.Token, token);

        if (result.Status != PassVerificationStatus.Valid || result.ScheduleIds.Count == 0)
            return new(new OperationFailedException("Pass", "This QR code is not a valid pass"));

        // The day the pass is used on: today when the visitor is registered for it, otherwise the first day on the pass.
        var today = await _visitorRegistrationService.GetVisitorRegistrationByCurrentDate(result.VisitorId, DateTimeOffset.UtcNow, token);

        Guid scheduleId = today.Success && result.ScheduleIds.Contains(today.Data!.VisitorAttendanceScheduleId) ? today.Data.VisitorAttendanceScheduleId : result.ScheduleIds.First();

        return new(new ResolvedPassTokenDto(result.VisitorId, scheduleId));
    }

    private async Task<ResponseResult<QRVerifiedVisitorDto>> VerifyPassInternal(VisitorPassVerificationDto model, CancellationToken token)
    {
        var visitorRegistrationResponse = await _visitorRegistrationService.GetVisitorRegistration(model.VisitorId, token);

        if (visitorRegistrationResponse.Success is false) return new(visitorRegistrationResponse.Errors);

        var visitorPassCategoryType = visitorRegistrationResponse.Data!.VisitorPassCategoryType;

        var currentDate = DateTimeOffset.UtcNow;

        var visitorAttendanceScheduleResponse = await _visitorRegistrationService.GetVisitorRegistrationByCurrentDate(model.VisitorId,
                                                                                                                      currentDate, token);

        if (visitorAttendanceScheduleResponse.Success is false) return new(visitorAttendanceScheduleResponse.Errors);

        var attendenceScheduleId = visitorPassCategoryType == VisitorPassCategoryType.PerDayPass ? model.AttendanceSheduleId : visitorAttendanceScheduleResponse.Data!.VisitorAttendanceScheduleId;

        var visitorAttendance = await _eventVisitorRepository.GetAttendanceToVerify(_loggedInUser.FacetsEventId,
                                                                                    visitorAttendanceScheduleResponse.Data!.EventDateId,
                                                                                    attendenceScheduleId,
                                                                                    token);

        if (visitorAttendance is null)
            return new(new OperationFailedException("Visitor Regsitration", "Visitor has no registration for current date"));

        var attendanceResponse = visitorAttendance.UpdateAttendance(Guid.Parse(_loggedInUser.UserId));

        if (attendanceResponse.Success is false) return new(attendanceResponse.Errors);

        var visitor = await GetVerifiedVisitorProjection(visitorAttendance.VisitorRegistrationId, token);

        await _eventVisitorRepository.SaveChangesAsync(token);

        return new(visitor);
    }

    public async Task<ResponseResult<PassVerificationResultDto>> ResolveVerifiedVisitorForGate(Guid registrationId, Guid visitorId, CancellationToken token)
    {
        // Same "today's schedule" lookup the verify path uses — a failure here means the pass is not
        // valid for the current date (NotValidToday). No attendance is mutated: the gate logs its own event.
        var scheduleResponse = await _visitorRegistrationService.GetVisitorRegistrationByCurrentDate(visitorId, DateTimeOffset.UtcNow, token);

        if (scheduleResponse.Success is false)
            return new(new PassVerificationResultDto(PassVerificationStatus.NotValidToday, null));

        var visitor = await GetVerifiedVisitorProjection(registrationId, token);

        if (visitor is null)
            return new(new PassVerificationResultDto(PassVerificationStatus.NotFound, null));

        return new(new PassVerificationResultDto(PassVerificationStatus.Valid, visitor));
    }

    // Shared visitor display/photo projection (name, pass category, profile image URL), reused by both the
    // verify-token path and the gate path so the DB query lives in exactly one place.
    private Task<QRVerifiedVisitorDto?> GetVerifiedVisitorProjection(Guid registrationId, CancellationToken token) =>
        _visitorRegistrationRepository.GetProjectedRegistrationBySpec(new QRVerifiedVisitorSpec(_loggedInUser.FacetsEventId, registrationId), token);

    public async Task<ResponseResult<QRVerifiedVisitorDto>> VerifyPavilionPass(VisitorPavilionPassVerificationDto model, CancellationToken token)
    {
        var currentDate = DateTimeOffset.UtcNow;

        var visitorPavilionSessionAttendanceScheduleResponse = await _visitorRegistrationService.GetPassVisitorRegistrationByCurrentDate(model.VisitorId,
                                                                                                                          model.PavilionId,
                                                                                                                          model.PavilionSessionId,
                                                                                                                          currentDate, token);

        if (visitorPavilionSessionAttendanceScheduleResponse.Success is false) return new(visitorPavilionSessionAttendanceScheduleResponse.Errors);

        var visitorPavilionSessionAttendanceSchedule = await _eventVisitorRepository.GetPavilionSessionAttendanceToVerify(_loggedInUser.FacetsEventId,
                                                                                                                          model.VisitorId,
                                                                                                                          model.PavilionId,
                                                                                                                          model.PavilionSessionId,
                                                                                                                          visitorPavilionSessionAttendanceScheduleResponse.Data!.EventDateId,
visitorPavilionSessionAttendanceScheduleResponse.Data!.VisitorPavilionAttendanceScheduleId,
                                                                                                                          token
                                                                                                                         );

        if (visitorPavilionSessionAttendanceSchedule is null)
            return new(new OperationFailedException("Visitor Regsitration", "Visitor has no registration for current date"));

        var attendanceResponse = visitorPavilionSessionAttendanceSchedule.UpdateAttendance();

        if (attendanceResponse.Success is false) return new(attendanceResponse.Errors);

        var visitor = await GetVerifiedVisitorProjection(visitorPavilionSessionAttendanceSchedule.VisitorRegistrationId, token);

        await _eventVisitorRepository.SaveChangesAsync(token);

        return new(visitor);
    }

    public async Task<ResponseResult<string>> EnsurePassToken(Guid registrationId, CancellationToken token)
    {
        var registration = await _visitorRegistrationRepository.GetRegistrationBySpec(new GetRegistrationForPassTokenSpec(registrationId),
                                                                                      token,
                                                                                      asTracking: true);

        if (registration is null)
            return new(new NotFoundException(nameof(registrationId), "Visitor Registration", registrationId));

        return await EnsurePassTokenInternal(registration, token);
    }

    public async Task<ResponseResult<string>> EnsurePassTokenForAttendanceSchedule(Guid attendanceScheduleId, CancellationToken token)
    {
        var registration = await _visitorRegistrationRepository.GetRegistrationBySpec(new GetRegistrationForPassTokenByScheduleSpec(attendanceScheduleId),
                                                                                      token,
                                                                                      asTracking: true);

        if (registration is null)
            return new(new NotFoundException(nameof(attendanceScheduleId), "Attendance schedule", attendanceScheduleId));

        return await EnsurePassTokenInternal(registration, token);
    }

    private async Task<ResponseResult<string>> EnsurePassTokenInternal(VisitorRegistration registration, CancellationToken token)
    {
        if (string.IsNullOrWhiteSpace(registration.PassToken) is false)
            return new(registration.PassToken);

        string passToken = _passTokenService.IssuePassToken(BuildPassTokenPayload(registration));

        registration.SetPassToken(passToken);

        await _visitorRegistrationRepository.SaveChangesAsync(token);

        return new(passToken);
    }

    // Mirrors the online-checkout finaliser: the token expires at the end of the last permitted date.
    private static PassTokenPayload BuildPassTokenPayload(VisitorRegistration registration)
    {
        var schedules = registration.VisitorAttendanceSchedules.Where(s => s.Cancelled is false).ToList();

        var scheduleIds = schedules.Select(s => s.Id).ToList();

        string category = registration.PassCategory?.Name ?? string.Empty;

        DateTimeOffset expiresAt = schedules.Count is 0
            ? DateTimeOffset.UtcNow.AddDays(1)
            : EndOfDay(schedules.Select(s => s.EventDate.Date).Max());

        return new PassTokenPayload(registration.Id,
                                    registration.VisitorId,
                                    registration.EventId,
                                    scheduleIds,
                                    category,
                                    expiresAt);
    }

    private static DateTimeOffset EndOfDay(DateTimeOffset date) => new DateTimeOffset(date.Date, date.Offset).AddDays(1).AddTicks(-1);
}
