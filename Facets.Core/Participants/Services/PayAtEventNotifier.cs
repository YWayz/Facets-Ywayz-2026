using System.Globalization;
using System.Net;
using Facets.Core.Common;
using Facets.Core.Common.Interfaces;
using Facets.Core.Events;
using Facets.Core.Events.Interfaces;
using Facets.Core.Participants.DTOs;
using Facets.Core.Participants.Interfaces;
using Facets.Core.Passes.Interfaces;
using Facets.Core.Payments.Interfaces;
using Facets.Core.Visitors.Interfaces;
using Facets.SharedKernal;
using Facets.SharedKernal.Extensions;
using Facets.SharedKernal.Helpers;
using Facets.SharedKernal.Interfaces;
using Microsoft.Extensions.Logging;
using static Facets.SharedKernal.AppEnums;

namespace Facets.Core.Participants.Services;

internal sealed class PayAtEventNotifier : IPayAtEventNotifier
{
    private const string TemplateName = "VisitorPayAtEventEmailTemplate.html";

    private readonly IEmailService _emailService;
    private readonly IEventService _eventService;
    private readonly IPassCategoryService _passCategoryService;
    private readonly IPriceQuoteService _priceQuoteService;
    private readonly IPublicPavilionService _publicPavilionService;
    private readonly IVisitorService _visitorService;
    private readonly ILoggedInUserService _loggedInUser;
    private readonly ILogger<PayAtEventNotifier> _logger;

    public PayAtEventNotifier(IEmailService emailService,
                              IEventService eventService,
                              IPassCategoryService passCategoryService,
                              IPriceQuoteService priceQuoteService,
                              IPublicPavilionService publicPavilionService,
                              IVisitorService visitorService,
                              ILoggedInUserService loggedInUser,
                              ILogger<PayAtEventNotifier> logger)
    {
        _emailService = emailService;
        _eventService = eventService;
        _passCategoryService = passCategoryService;
        _priceQuoteService = priceQuoteService;
        _publicPavilionService = publicPavilionService;
        _visitorService = visitorService;
        _loggedInUser = loggedInUser;
        _logger = logger;
    }

    public async Task Send(CreatePendingCheckoutDto model, Guid visitorId, CancellationToken token)
    {
        try
        {
            string? to = model.Email?.Trim();

            if (ContactValidation.IsValidEmail(to) is false)
            {
                _logger.LogWarning("Pay at Event: no valid email address for visitor {VisitorId}, so no registration email was sent", visitorId);
                return;
            }

            Guid eventId = _loggedInUser.FacetsEventId;

            var eventResponse = await _eventService.GetEventById(eventId, token);
            var categoryResponse = await _passCategoryService.GetPassCategoryForActiveEventById(eventId, model.PassCategoryId, token);
            var visitorResponse = await _visitorService.GetVisitorById(visitorId, token);
            var quoteResponse = await _priceQuoteService.GetPublicQuote(eventId, model.PassCategoryId, model.EventDateIDs, token, model.PavilionSessionIDs);

            if (eventResponse.Success is false || categoryResponse.Success is false || visitorResponse.Success is false || quoteResponse.Success is false)
            {
                _logger.LogWarning("Pay at Event: could not gather the details for visitor {VisitorId}, so no registration email was sent", visitorId);
                return;
            }

            var eventDates = eventResponse.Data!.EventDates;

            var dayIds = model.EventDateIDs.Count > 0 ? model.EventDateIDs : EventDayDefaults.UpcomingDayIds(eventDates).ToList();

            string dates = string.Join(", ", eventDates.Where(d => dayIds.Contains(d.Key)).Select(d => d.Value).OrderBy(d => d)
                                                       .Select(d => d.GetLocalTime(AppConstants.SriLankaTimeZone).ToApplicationDateFormat()));

            string amountDue = $"{quoteResponse.Data!.Currency} {quoteResponse.Data.Amount:N2}";

            string? pavilionHtml = await DescribePavilionSessions(eventId, model, token);

            string template = await _emailService.GetEmailTemplate(TemplateName);

            var email = EmailBuilder.BuildPayAtEventRegistrationMessage(toEmailAddress: to!,
                                                                        eventName: eventResponse.Data.Name,
                                                                        visitorFirstName: model.FirstName,
                                                                        visitorLastName: model.LastName,
                                                                        visitorReference: visitorResponse.Data!.VisitorReference,
                                                                        visitorIdentityType: model.VisitorIdentityType,
                                                                        identificationNumber: model.NICNumber ?? model.PassportNumber ?? string.Empty,
                                                                        commaDelimeteredDates: dates,
                                                                        passCategory: categoryResponse.Data!.Name,
                                                                        amountDue: amountDue,
                                                                        pavilionSessionsHtml: pavilionHtml,
                                                                        template: template);

            await _emailService.SendEmailByQueue(email);

            _logger.LogInformation("Pay at Event registration email queued for visitor {VisitorId}", visitorId);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            // The registration is already saved: a missing email must not turn it into an error for the visitor.
            _logger.LogError(ex, "Pay at Event registration email could not be queued for visitor {VisitorId}", visitorId);
        }
    }

    // "Gem Pavilion: 04 Jan 2027, 10:00 AM - 12:00 PM" per session, one per line (HTML-encoded here because the lines hold a line break).
    private async Task<string?> DescribePavilionSessions(Guid eventId, CreatePendingCheckoutDto model, CancellationToken token)
    {
        if (model.PavilionSessionIDs.Count is 0) return null;

        var optionsResponse = await _publicPavilionService.GetOptions(eventId, model.PassCategoryId, token, includeFull: true);

        if (optionsResponse.Success is false) return null;

        var lines = new List<string>();

        foreach (var pavilion in optionsResponse.Data!)
        {
            foreach (var session in pavilion.Sessions.Where(s => model.PavilionSessionIDs.Contains(s.Id)))
            {
                var day = session.EventDate.GetLocalTime(AppConstants.SriLankaTimeZone).ToApplicationDateFormat();
                var start = session.StartTime.GetLocalTime(AppConstants.SriLankaTimeZone).ToString("h:mm tt", CultureInfo.InvariantCulture);
                var end = session.EndTime.GetLocalTime(AppConstants.SriLankaTimeZone).ToString("h:mm tt", CultureInfo.InvariantCulture);

                lines.Add($"{WebUtility.HtmlEncode(pavilion.Name)}: {WebUtility.HtmlEncode(day)}, {start} &ndash; {end}");
            }
        }

        return lines.Count is 0 ? null : string.Join("<br>", lines);
    }
}
