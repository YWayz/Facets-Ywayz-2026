using Facets.Core.Common.Interfaces;
using Facets.Core.Payments.Interfaces.LineItemHadlers;
using Facets.Core.Payments.PaymentCalculationHandlers;
using Facets.SharedKernal.Responses;
using static Facets.SharedKernal.AppEnums;

namespace Facets.Core.Payments.Services.LineItemHandlers;

internal sealed class EventDateLineItemHandler : IEventDateLineItemHandler
{
    private IAsyncHandler<PaymentCalculationHandlerModel>? _next;

    public async Task<ResponseResult> Handle(PaymentCalculationHandlerModel model)
    {
        var paymentAmountHandler = new NonChargableHandler();
        paymentAmountHandler.SetNextHandler(new OnlineRegistrationDiscountedRateHandler())
                            .SetNextHandler(new EntireEventDiscountedRateHandler())
                            .SetNextHandler(new EarlyRegistrationDiscountedRateHandler())
                            .SetNextHandler(new StandardRateHandler());

        var eventDateRateResponse = paymentAmountHandler.Handle(model);

        if (eventDateRateResponse.Success is false) return new(eventDateRateResponse.Errors);

        var scheduleIds = model.InternalCreateInvoiceDto.InvoiceLineItemSets[InvoiceLineItemType.VisitorEventAttendance].ToList();

        // A category can cap the total for 2 or more days (e.g. 1 day 3,000, 2 or 3 days 5,000): the cap is shared across the days.
        var amounts = CapAmounts(eventDateRateResponse.Data!.AmountPerLineItem,
                                 scheduleIds.Count,
                                 model.InternalCreateInvoiceDto.InvoicePaymentInfo.MultiDayMaximumTotal);

        for (int i = 0; i < scheduleIds.Count; i++)
        {
            model.AddLineItem(new(scheduleIds[i], amounts[i], InvoiceLineItemType.VisitorEventAttendance));
        }

        model.ProcessedInvoiceData = eventDateRateResponse.Data!;

        var response = await (_next?.Handle(model) ?? Task.FromResult(new ResponseResult()));

        return response;
    }

    internal static decimal[] CapAmounts(decimal perDay, int days, decimal? cap)
    {
        var amounts = Enumerable.Repeat(perDay, days).ToArray();

        if (cap is null || days < 2 || perDay <= 0 || perDay * days <= cap.Value) return amounts;

        decimal each = Math.Floor(cap.Value / days * 100m) / 100m;

        for (int i = 0; i < days; i++) amounts[i] = each;

        amounts[^1] = cap.Value - (each * (days - 1)); // the last day absorbs the rounding so the total is exactly the cap

        return amounts;
    }

    public IAsyncHandler<PaymentCalculationHandlerModel> SetNextHandler(IAsyncHandler<PaymentCalculationHandlerModel> next)
    {
        return _next = next;
    }
}
