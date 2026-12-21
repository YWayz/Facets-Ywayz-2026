using Facets.Core.Common;
using Facets.Core.Common.Interfaces;
using Facets.Core.Events.Interfaces;
using Facets.Core.Participants.DTOs;
using Facets.Core.Participants.Entities;
using Facets.Core.Participants.Interfaces;
using Facets.Core.Participants.Specs;
using Facets.Core.Passes.Services;
using Facets.Core.Payments.Interfaces;
using Facets.Core.Payments.Specs;
using Facets.Core.Security.Dtos;
using Facets.Core.Security.Interfaces;
using Facets.SharedKernal;
using Facets.SharedKernal.Exceptions;
using Facets.SharedKernal.Extensions;
using Facets.SharedKernal.Helpers;
using Facets.SharedKernal.Interfaces;
using Facets.SharedKernal.Responses;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using static Facets.SharedKernal.AppEnums;

namespace Facets.Core.Participants.Services;

/// <summary>
/// One-off: sends the new registration email (new template, QR code, buyer flyer) to registrations that were made on the old system.
/// Those registrations have no signed pass, so one is issued for each (the QR code in their earlier email does not work with the new
/// gate). Safe by design: a dry run is the default, a real send needs two switches, a batch is capped, a registration that already has a
/// signed pass is skipped (so running it twice never sends twice), and one failure does not stop the others.
/// </summary>
internal sealed class PassReissueService : IPassReissueService
{
    private const int MaxPerCall = 100;
    private const string TemplateName = "VisitorRegistrationSuccessEmailTemplate.html";

    private readonly IVisitorRegistrationRepository _registrationRepository;
    private readonly IInvoiceRepository _invoiceRepository;
    private readonly IEventService _eventService;
    private readonly IPassTokenService _passTokenService;
    private readonly IEmailService _emailService;
    private readonly ILoggedInUserService _loggedInUser;
    private readonly PublicSiteConfig _publicSiteConfig;
    private readonly ILogger<PassReissueService> _logger;

    public PassReissueService(IVisitorRegistrationRepository registrationRepository,
                              IInvoiceRepository invoiceRepository,
                              IEventService eventService,
                              IPassTokenService passTokenService,
                              IEmailService emailService,
                              ILoggedInUserService loggedInUser,
                              IOptions<PublicSiteConfig> publicSiteConfig,
                              ILogger<PassReissueService> logger)
    {
        _registrationRepository = registrationRepository;
        _invoiceRepository = invoiceRepository;
        _eventService = eventService;
        _passTokenService = passTokenService;
        _emailService = emailService;
        _loggedInUser = loggedInUser;
        _publicSiteConfig = publicSiteConfig.Value;
        _logger = logger;
    }

    public async Task<ResponseResult<PassReissueResultDto>> Reissue(PassReissueRequestDto request, CancellationToken token)
    {
        if (request.DryRun is false && request.Confirm is false)
            return new(new BadRequestException(nameof(request.Confirm), "A real send needs both dryRun=false and confirm=true."));

        bool send = request.DryRun is false;

        // Foreign Buyer registrations only: local visitors and team members are never touched by this tool.
        var types = new List<PassCategoryType> { PassCategoryType.ForeignBuyer };

        string? bcc = string.IsNullOrWhiteSpace(request.BccAddress) ? null : request.BccAddress.Trim();

        if (bcc is not null && ContactValidation.IsValidEmail(bcc) is false)
            return new(new BadRequestException(nameof(request.BccAddress), "The BCC address is not a valid email address."));

        if (send && bcc is null)
            return new(new BadRequestException(nameof(request.BccAddress), "A real send needs a BCC address, so you can see exactly who each email went to."));

        string siteBase = (_publicSiteConfig.BaseUrl ?? string.Empty).Trim().TrimEnd('/');

        if (send && string.IsNullOrWhiteSpace(siteBase))
            return new(new OperationFailedException("PublicSite", "PublicSite:BaseUrl is not configured, so the emails would have no pass link. Nothing was sent."));

        Guid eventId = _loggedInUser.FacetsEventId;

        var eventResponse = await _eventService.GetEventById(eventId, token);

        if (eventResponse.Success is false) return new(eventResponse.Errors);

        string eventName = eventResponse.Data!.Name;

        var candidates = await _registrationRepository.ListRegistrationsBySpec(
            new PassReissueCandidatesSpec(eventId, types, onlyWithoutPassToken: request.IncludeAlreadyReissued is false, request.RegistrationIds),
            token,
            asTracking: send);

        int limit = Math.Clamp(request.Limit ?? MaxPerCall, 1, MaxPerCall);
        var batch = candidates.Take(limit).ToList();

        // Reference number and amount for the receipt part of the email.
        var invoices = batch.Count is 0
            ? new List<Facets.Core.Payments.Entities.Invoice>()
            : (await _invoiceRepository.GetInvoicesBySpec(new InvoicesForRegistrationsSpec(batch.Select(b => b.Id).ToList()), token)).ToList();

        string template = send ? await _emailService.GetEmailTemplate(TemplateName) : string.Empty;

        var items = new List<PassReissueItemDto>();
        int queued = 0, skipped = 0, failed = 0;

        foreach (var registration in batch)
        {
            var visitor = registration.Visitor;
            string name = $"{visitor.FirstName} {visitor.LastName}".Trim();
            string masked = request.ShowFullEmails ? (visitor.Email ?? "(none)").Trim() : MaskEmail(visitor.Email);
            string category = registration.PassCategory.Name;

            if (ContactValidation.IsValidEmail(visitor.Email) is false)
            {
                skipped++;
                items.Add(new(registration.Id, name, masked, category, "Skipped: no valid email address"));
                continue;
            }

            var schedules = registration.VisitorAttendanceSchedules.Where(s => s.Cancelled is false).ToList();

            if (schedules.Count is 0)
            {
                skipped++;
                items.Add(new(registration.Id, name, masked, category, "Skipped: no active attendance day"));
                continue;
            }

            bool hasPass = string.IsNullOrWhiteSpace(registration.PassToken) is false;

            if (send is false)
            {
                items.Add(new(registration.Id, name, masked, category, hasPass ? "Would send (existing signed pass)" : "Would send (a new signed pass will be issued)"));
                continue;
            }

            try
            {
                string passToken = EnsurePassToken(registration, schedules);

                // The pass (and its registry row) is saved BEFORE the email is queued: an email must never carry a QR code that is not on record.
                await _registrationRepository.SaveChangesAsync(token);

                var invoice = invoices.FirstOrDefault(i => i.VisitorRegistrationId == registration.Id);

                string dates = string.Join(", ", schedules.Select(s => s.EventDate.Date).OrderBy(d => d)
                                                          .Select(d => d.GetLocalTime(AppConstants.SriLankaTimeZone).ToApplicationDateFormat()));

                string amountPaid = invoice is { TotalAmount: > 0 }
                    ? $"{AppConstants.OnePay.ApplicableCurrency} {invoice.TotalAmount:N2}"
                    : "Complimentary";

                var email = EmailBuilder.BuildEventRegistrationCompletedMessage(toEmailAddress: visitor.Email!.Trim(),
                                                                                eventName: eventName,
                                                                                visitorFirstName: visitor.FirstName,
                                                                                visitorLastName: visitor.LastName,
                                                                                visitorReference: visitor.VisitorReference,
                                                                                visitorIdentityType: visitor.VisitorIdentityType,
                                                                                identificationNumber: visitor.NICNumber ?? visitor.PassportNumber ?? string.Empty,
                                                                                commaDelimeteredDates: dates,
                                                                                template,
                                                                                new List<byte[]>(),
                                                                                passCategory: category,
                                                                                referenceNumber: invoice?.ReferenceNumber ?? "n/a",
                                                                                amountPaid: amountPaid,
                                                                                qrPngBytes: QrPngRenderer.Render(passToken),
                                                                                passUrl: $"{siteBase}/registration/pass?t={Uri.EscapeDataString(passToken)}",
                                                                                passPdfUrl: null,
                                                                                includeBuyerPrivileges: registration.PassCategory.PassCategoryType is PassCategoryType.ForeignBuyer,
                                                                                isReissue: true);

                email.Bcc = bcc;

                await _emailService.SendEmailByQueue(email);

                queued++;
                items.Add(new(registration.Id, name, masked, category, "Queued"));

                _logger.LogInformation("Re-issued pass email queued for registration {RegistrationId} ({Category})", registration.Id, category);

                if (request.PauseMilliseconds > 0) await Task.Delay(Math.Min(request.PauseMilliseconds, 5000), token);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                failed++;
                items.Add(new(registration.Id, name, masked, category, $"Failed: {ex.Message}"));

                _logger.LogError(ex, "Could not re-issue the pass email for registration {RegistrationId}", registration.Id);
            }
        }

        _logger.LogInformation("Pass re-issue {Mode}: {Matched} matched, {Considered} considered, {Queued} queued, {Skipped} skipped, {Failed} failed",
                               send ? "SEND" : "DRY RUN", candidates.Count, batch.Count, queued, skipped, failed);

        return new(new PassReissueResultDto(request.DryRun, candidates.Count, batch.Count, queued, skipped, failed, items));
    }

    // The registration's signed pass: the one it already has, or a new one valid until the end of its last event day (same rule as the online finaliser).
    private string EnsurePassToken(VisitorRegistration registration, IReadOnlyList<VisitorAttendanceSchedule> schedules)
    {
        if (string.IsNullOrWhiteSpace(registration.PassToken) is false) return registration.PassToken!;

        var last = schedules.Select(s => s.EventDate.Date).Max();

        string token = _passTokenService.IssuePassToken(new PassTokenPayload(registration.Id,
                                                                             registration.VisitorId,
                                                                             registration.EventId,
                                                                             schedules.Select(s => s.Id).ToList(),
                                                                             registration.PassCategory.Name,
                                                                             new DateTimeOffset(last.Date, last.Offset).AddDays(1).AddTicks(-1)));

        registration.SetPassToken(token);

        return token;
    }

    // "j***@g***.com": enough to recognise the address, not enough to read it.
    private static string MaskEmail(string? email)
    {
        if (string.IsNullOrWhiteSpace(email) || email.Contains('@') is false) return "(none)";

        var parts = email.Trim().Split('@', 2);
        string domain = parts[1];
        int dot = domain.LastIndexOf('.');

        string domainName = dot > 0 ? domain[..dot] : domain;
        string tld = dot > 0 ? domain[dot..] : string.Empty;

        return $"{(parts[0].Length > 0 ? parts[0][0] : '*')}***@{(domainName.Length > 0 ? domainName[0] : '*')}***{tld}";
    }
}
