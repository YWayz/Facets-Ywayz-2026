using System.Collections.Concurrent;
using Facets.Core.Participants.DTOs;
using Facets.Core.Participants.Entities;
using Facets.Core.Participants.Interfaces;
using Facets.Core.Payments.Entities;
using Facets.Core.Payments.Interfaces;
using Facets.Core.Payments.Specs;
using Facets.Core.Security.Dtos;
using Facets.Core.Security.Interfaces;
using Facets.SharedKernal.Exceptions;
using Facets.SharedKernal.Responses;
using static Facets.SharedKernal.AppEnums;

namespace Facets.Core.Participants.Services;

internal sealed class CheckoutFinalisationService : ICheckoutFinalisationService
{
    private readonly IInvoiceRepository _invoiceRepository;
    private readonly IPaymentRepository _paymentRepository;
    private readonly IPassTokenService _passTokenService;

    // One finalisation per invoice at a time. Two requests for the same invoice (a kiosk polling the card terminal while an earlier poll is
    // still recording the approval, or the OnePay webhook and the visitor's return page) would each find it unpaid and each record a payment,
    // queue an email and issue a pass. The second one now waits, then finds the invoice paid and returns. (One API instance, as documented.)
    private static readonly ConcurrentDictionary<Guid, SemaphoreSlim> InvoiceLocks = new();

    public CheckoutFinalisationService(IInvoiceRepository invoiceRepository,
                                       IPaymentRepository paymentRepository,
                                       IPassTokenService passTokenService)
    {
        _invoiceRepository = invoiceRepository;
        _paymentRepository = paymentRepository;
        _passTokenService = passTokenService;
    }

    public async Task<ResponseResult> Finalise(CheckoutFinalisationContext context, CancellationToken token)
    {
        var gate = InvoiceLocks.GetOrAdd(context.InvoiceId, _ => new SemaphoreSlim(1, 1));

        await gate.WaitAsync(token);

        try
        {
            return await FinaliseExclusive(context, token);
        }
        finally
        {
            gate.Release();
        }
    }

    private async Task<ResponseResult> FinaliseExclusive(CheckoutFinalisationContext context, CancellationToken token)
    {
        var invoice = await _invoiceRepository.GetInvoiceBySpec(new InvoiceForCheckoutFinalisationSpec(context.InvoiceId), token, asTracking: true);

        if (invoice is null) return new(new NotFoundException(nameof(context.InvoiceId), "Invoice", context.InvoiceId));

        var registration = invoice.VisitorRegistration;

        // Idempotency: already paid, or already finalised (pass token issued for the free path).
        if (invoice.PaymentStatus is PaymentStatus.Paid || registration.PassToken is not null) return new();

        // Construct the Payment exactly as the OnePay webhook does: the ctor calls invoice.MarkAsPaid()
        // which registers the completion email/SMS event, and downgrades to NoPaymentNeeded for a free
        // (zero-amount) invoice.
        Payment payment = new(context.PaymentMethod,
                              lastFourDigitsOfCreditCard: string.IsNullOrWhiteSpace(context.LastFourDigitsOfCard) ? "n/a" : context.LastFourDigitsOfCard,
                              cardPaymentReferenceNumber: string.IsNullOrWhiteSpace(context.PaymentReference) ? "n/a" : context.PaymentReference,
                              invoice,
                              isOnlinePayment: context.IsOnlinePayment);

        _paymentRepository.Add(payment);

        registration.Confirm();

        string passToken = _passTokenService.IssuePassToken(BuildPassTokenPayload(registration));

        registration.SetPassToken(passToken);

        // Single save: domain event dispatch + the existing completion email/SMS happen here.
        await _paymentRepository.SaveChangesAsync(token);

        return new();
    }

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

    // Expiry is the end of the last permitted event date.
    private static DateTimeOffset EndOfDay(DateTimeOffset date) => new DateTimeOffset(date.Date, date.Offset).AddDays(1).AddTicks(-1);
}
