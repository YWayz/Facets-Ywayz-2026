using Facets.Core.Events;
using Facets.Core.Events.Interfaces;
using Facets.Core.Passes;
using Facets.Core.Passes.Interfaces;
using Facets.Core.Payments.DTOs;
using Facets.Core.Payments.Interfaces;
using Facets.SharedKernal;
using Facets.SharedKernal.Exceptions;
using Facets.SharedKernal.Responses;
using static Facets.SharedKernal.AppEnums;

namespace Facets.Core.Payments.Services;

internal sealed class PriceQuoteService : IPriceQuoteService
{
    private readonly IEventService _eventService;
    private readonly IPassCategoryService _passCategoryService;
    private readonly IInvoiceService _invoiceService;
    private readonly IPublicPavilionService _publicPavilionService;

    public PriceQuoteService(IEventService eventService, IPassCategoryService passCategoryService, IInvoiceService invoiceService, IPublicPavilionService publicPavilionService)
    {
        _publicPavilionService = publicPavilionService;
        _eventService = eventService;
        _passCategoryService = passCategoryService;
        _invoiceService = invoiceService;
    }

    public async Task<ResponseResult<PriceQuoteDto>> GetPublicQuote(Guid eventId, Guid passCategoryId, IEnumerable<Guid>? selectedDays, CancellationToken token, IEnumerable<Guid>? pavilionSessionIds = null)
    {
        var type = await _passCategoryService.GetPassCategoryType(eventId, passCategoryId, token);

        if (PublicPassCategoryRules.IsOpenToPublic(type) is false)
            return new(new NotFoundException(nameof(passCategoryId), "Pass category", passCategoryId));

        var eventResponse = await _eventService.GetEventById(eventId, token);

        if (eventResponse.Success is false) return new(eventResponse.Errors);

        var categoryResponse = await _passCategoryService.GetPassCategoryForActiveEventById(eventId, passCategoryId, token);

        if (categoryResponse.Success is false) return new(categoryResponse.Errors);

        var setting = categoryResponse.Data!.PassCategorySettings.FirstOrDefault();

        if (setting is null) return new(new OperationFailedException("PassCategory", "Pass category setting is not available"));

        var allDayIds = eventResponse.Data!.EventDates.Select(d => d.Key).ToList();

        // The days a visitor can still pick (today and later). When nothing is chosen, all of them: the same days the checkout uses.
        var availableIds = EventDayDefaults.UpcomingDayIds(eventResponse.Data.EventDates);

        var chosen = selectedDays?.Distinct().ToList() ?? new List<Guid>();

        if (chosen.Any(id => availableIds.Contains(id) is false))
            return new(new OperationFailedException("days", "One of the selected days is not available"));

        IReadOnlyList<Guid> days = chosen.Count > 0 ? chosen : availableIds;

        var totalResponse = await _invoiceService.QuoteTotal(eventId, days, allDayIds, new InvoicePaymentInfo(setting.Id,
                                                                                                             setting.PassCategoryId,
                                                                                                             setting.IsChargeable,
                                                                                                             setting.Rate,
                                                                                                             setting.DiscountedRate,
                                                                                                             setting.ApplyEarlyRegistrationDiscountedRate,
                                                                                                             setting.ApplyOnlineRegistrationDiscountedRate,
                                                                                                             setting.ApplyEntireEventDiscountedRate,
                                                                                                             setting.EarlyRegistrationDiscountedRateValidUntil,
                                                                                                             setting.RateType,
                                                                                                             setting.MultiDayMaximumTotal), token);

        if (totalResponse.Success is false) return new(totalResponse.Errors);

        decimal passAmount = totalResponse.Data;

        // Pavilion sessions chosen on the form are priced at the pavilion's rate for this pass type, on top of the pass.
        var pavilionResponse = await _publicPavilionService.PriceSelection(eventId, passCategoryId, pavilionSessionIds?.ToList() ?? new List<Guid>(), chosen, token);

        if (pavilionResponse.Success is false) return new(pavilionResponse.Errors);

        decimal amount = passAmount + pavilionResponse.Data;

        var dayList = eventResponse.Data.EventDates
                                    .Where(d => availableIds.Contains(d.Key))
                                    .OrderBy(d => d.Value)
                                    .Select(d => new QuoteDayDto(d.Key, d.Value, days.Contains(d.Key)))
                                    .ToList();

        return new(new PriceQuoteDto(amount, AppConstants.OnePay.ApplicableCurrency, days.Count, IsComplimentary: amount is 0, dayList, PavilionAmount: pavilionResponse.Data));
    }
}
