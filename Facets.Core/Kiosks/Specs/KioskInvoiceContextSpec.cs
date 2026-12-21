using Ardalis.Specification;
using Facets.Core.Payments.Entities;
using static Facets.SharedKernal.AppEnums;

namespace Facets.Core.Kiosks.Specs;

/// <summary>Minimal projection of a (possibly Pending) kiosk invoice: amount, reference, status, counter.</summary>
public sealed record KioskInvoiceContextDto(Guid InvoiceId,
                                            decimal TotalAmount,
                                            string ReferenceNumber,
                                            PaymentStatus PaymentStatus,
                                            Guid? RegistrationCounterId,
                                            Guid VisitorRegistrationId);

/// <summary>
/// Loads the kiosk invoice context. Ignores the global query filter because the invoice's registration
/// may still be Pending, and excludes cancelled invoices.
/// </summary>
public sealed class KioskInvoiceContextSpec : Specification<Invoice, KioskInvoiceContextDto>
{
    public KioskInvoiceContextSpec(Guid invoiceId)
    {
        Query.IgnoreQueryFilters();

        Query.Where(w => w.Id == invoiceId && w.InvoiceCancelled == false);

        Query.Select(w => new KioskInvoiceContextDto(w.Id, w.TotalAmount, w.ReferenceNumber, w.PaymentStatus, w.RegistrationCounterId, w.VisitorRegistrationId));
    }
}
