using Facets.Core.Common;
using Facets.Core.Common.Dtos;
using Facets.Core.Common.Interfaces;
using Facets.Core.Events.Interfaces;
using Facets.Core.Participants.Entities;
using Facets.Core.Passes.Interfaces;
using Facets.Core.Passes.Services;
using Facets.Core.Payments.Events;
using Facets.Core.Security.Dtos;
using Facets.Core.Security.Interfaces;
using Facets.Core.Visitors.Interfaces;
using Facets.SharedKernal;
using Facets.SharedKernal.Extensions;
using Facets.SharedKernal.Helpers;
using Facets.SharedKernal.Responses;
using MediatR;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using static Facets.SharedKernal.AppEnums;

namespace Facets.Core.Payments.EventHandlers;

internal sealed class VisitorRegistrationCompleteMessageSendingEventHandler : INotificationHandler<VisitorInvoicingEventEvent>
{
    private readonly IVisitorService _visitorService;
    private readonly IEventService _eventService;
    private readonly ISMSService _smsService;
    private readonly IEmailService _emailService;
    private readonly IPassTokenService _passTokenService;
    private readonly IPassCategoryService _passCategoryService;
    private readonly PublicSiteConfig _publicSiteConfig;
    private readonly ILogger<VisitorRegistrationCompleteMessageSendingEventHandler> _logger;

    public VisitorRegistrationCompleteMessageSendingEventHandler(IVisitorService visitorService,
                                                                 IEventService eventService,
                                                                 ISMSService smsService,
                                                                 IEmailService emailService,
                                                                 IPassTokenService passTokenService,
                                                                 IPassCategoryService passCategoryService,
                                                                 IOptions<PublicSiteConfig> publicSiteConfig,
                                                                 ILogger<VisitorRegistrationCompleteMessageSendingEventHandler> logger)
    {
        _visitorService = visitorService;
        _eventService = eventService;
        _smsService = smsService;
        _emailService = emailService;
        _passTokenService = passTokenService;
        _passCategoryService = passCategoryService;
        _publicSiteConfig = publicSiteConfig.Value;
        _logger = logger;
    }

    public async Task Handle(VisitorInvoicingEventEvent notification, CancellationToken cancellationToken)
    {
        var eventRespone = await _eventService.GetEventById(notification.VisitorRegistration.EventId, cancellationToken);

        var assignedEventDateIds = notification.VisitorRegistration.VisitorAttendanceSchedules.Select(s => s.EventDateId);

        var eventDates = eventRespone.Data!.EventDates
                                           .Where(w => assignedEventDateIds.Contains(w.Key))
                                           .Select(s => s.Value)
                                           .OrderBy(o => o);

        var localDates = eventDates.Select(s => s.GetLocalTime(AppConstants.SriLankaTimeZone).ToApplicationDateFormat()).ToList();

        if (localDates.Count is 0) return;

        string commaDelimeteredDates = string.Join(", ", localDates);

        var visitorResponse = await _visitorService.GetVisitorById(notification.VisitorRegistration.VisitorId, cancellationToken);

        var visitor = visitorResponse.Data!;
        bool isSriLankanNumber = MobileNumberHelper.IsSriLankaNumber(visitor.MobileNumber);

        var visitorId = visitor.Id;

        // The QR is ALWAYS the signed pass token - the only thing the gate accepts. Registrations paid
        // through the online/kiosk finaliser already carry one; counter/admin and legacy OnePay payments
        // do not yet, so it is issued here (in memory - the outer SaveChanges persists the token and its
        // revocation-registry row). There is deliberately no plain-JSON fallback: a QR the gate rejects
        // is worse than none.
        string? passToken = EnsurePassToken(notification.VisitorRegistration, eventDates.ToList());

        byte[]? qrPng = passToken is null ? null : QrPngRenderer.Render(passToken);

        // Link to the hosted pass page (shows the QR and offers the PDF download). The visitor usually
        // opens the email on a different device from the one they registered on, so the link carries the
        // signed pass token, which is what the page uses to load the pass (no login needed).
        // Only built when the public site address is configured - an email must never carry a link to
        // an internal hostname.
        string? passUrl = null;
        string? passPdfUrl = null;
        string siteBase = (_publicSiteConfig.BaseUrl ?? string.Empty).Trim().TrimEnd('/');

        if (passToken is not null && string.IsNullOrWhiteSpace(siteBase) is false)
        {
            passUrl = $"{siteBase}/registration/pass?t={Uri.EscapeDataString(passToken)}";
        }

        // A3 receipt details. Reference number and amount come straight off the invoice; the pass
        // category is read defensively because it is not loaded on every invoicing path.
        string passCategory = notification.VisitorRegistration.PassCategory?.Name ?? string.Empty;
        string referenceNumber = notification.Invoice.ReferenceNumber;
        string amountPaid = notification.Invoice.TotalAmount > 0
            ? $"{AppConstants.OnePay.ApplicableCurrency} {notification.Invoice.TotalAmount:N2}"
            : "Complimentary";

        // Buyer passes also get the FACETS VIP Buyer Programme (privileges) in the email and the flyer attached.
        var passCategoryType = notification.VisitorRegistration.PassCategory?.PassCategoryType
                               ?? await _passCategoryService.GetPassCategoryType(notification.VisitorRegistration.EventId,
                                                                                notification.VisitorRegistration.PassCategoryId,
                                                                                cancellationToken);

        bool includeBuyerPrivileges = passCategoryType is PassCategoryType.ForeignBuyer;

        await SendEventRegistrationCompletedMessage();

        async Task<ResponseResult> SendEventRegistrationCompletedMessage()
        {
            // SMS behaviour is unchanged: Sri Lankan numbers still receive the SMS.
            if (isSriLankanNumber)
            {
                await _smsService
                .SendSMSByQueue(SMSMessage.BuildEventRegistrationCompletedMessage(mobileNumber: visitor.MobileNumber,
                                                                                  eventName: eventRespone.Data.Name,
                                                                                  visitorFirstName: visitor.FirstName,
                                                                                  visitorLastName: visitor.LastName,
                                                                                  visitorReference: visitor.VisitorReference,
                                                                                  visitorIdentityType: visitor.VisitorIdentityType,
                                                                                  identificationNumber: visitor.NICNumber ?? visitor.PassportNumber!,
                                                                                  commaDelimeteredDates: commaDelimeteredDates));
            }

            // A3: whenever the visitor has an email, also send the pass email (previously only
            // non-Sri-Lankan numbers got it). SMS and email are each sent at most once, so there is
            // no duplicate within a channel.
            if (string.IsNullOrWhiteSpace(visitor.Email) is false && qrPng is not null)
            {
                // This handler runs BEFORE the payment is saved, so a mail/queue failure must never
                // abort the payment: log it and carry on.
                try
                {
                string template = await _emailService.GetEmailTemplate("VisitorRegistrationSuccessEmailTemplate.html");

                await _emailService.SendEmailByQueue(EmailBuilder.BuildEventRegistrationCompletedMessage(
                                                                                  toEmailAddress: visitor.Email!,
                                                                                  eventName: eventRespone.Data.Name,
                                                                                  visitorFirstName: visitor.FirstName,
                                                                                  visitorLastName: visitor.LastName,
                                                                                  visitorReference: visitor.VisitorReference,
                                                                                  visitorIdentityType: visitor.VisitorIdentityType,
                                                                                  identificationNumber: visitor.NICNumber ?? visitor.PassportNumber!,
                                                                                  commaDelimeteredDates: commaDelimeteredDates,
                                                                                  template, new List<byte[]>(),
                                                                                  passCategory: passCategory,
                                                                                  referenceNumber: referenceNumber,
                                                                                  amountPaid: amountPaid,
                                                                                  qrPngBytes: qrPng,
                                                                                  passUrl: passUrl,
                                                                                  passPdfUrl: passPdfUrl,
                                                                                  includeBuyerPrivileges: includeBuyerPrivileges));
                }
                catch (Exception ex)
                {
                    _logger.LogError(ex, "Could not queue the registration pass email for registration {RegistrationId}", notification.VisitorRegistration.Id);
                }
            }
            else if (string.IsNullOrWhiteSpace(visitor.Email) is false)
            {
                _logger.LogError("Registration {RegistrationId} has no signed pass token, so no pass email was sent", notification.VisitorRegistration.Id);
            }

            return new();
        }

    }

    private string? EnsurePassToken(VisitorRegistration registration, IReadOnlyList<DateTimeOffset> assignedEventDates)
    {
        if (string.IsNullOrWhiteSpace(registration.PassToken) is false) return registration.PassToken;

        try
        {
            var scheduleIds = registration.VisitorAttendanceSchedules.Where(s => s.Cancelled is false).Select(s => s.Id).ToList();

            // Valid until the end of the last permitted event day (same rule as the online finaliser).
            DateTimeOffset expiresAt = assignedEventDates.Count is 0
                ? DateTimeOffset.UtcNow.AddDays(1)
                : new DateTimeOffset(assignedEventDates.Max().Date, assignedEventDates.Max().Offset).AddDays(1).AddTicks(-1);

            string token = _passTokenService.IssuePassToken(new PassTokenPayload(registration.Id,
                                                                                 registration.VisitorId,
                                                                                 registration.EventId,
                                                                                 scheduleIds,
                                                                                 registration.PassCategory?.Name ?? string.Empty,
                                                                                 expiresAt));

            registration.SetPassToken(token);

            return token;
        }
        catch (Exception ex)
        {
            // e.g. PassTokenConfig:SigningKey is not configured in this host (the Functions app needs it too).
            _logger.LogError(ex, "Could not issue a signed pass token for registration {RegistrationId}", registration.Id);

            return null;
        }
    }
}
