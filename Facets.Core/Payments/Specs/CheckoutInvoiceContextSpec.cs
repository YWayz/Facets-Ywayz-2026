using Ardalis.Specification;
using Facets.Core.Payments.DTOs;
using Facets.Core.Payments.Entities;

namespace Facets.Core.Payments.Specs;

/// <summary>
/// Loads the gateway context projection for a (possibly pending) checkout invoice.
/// Ignores the global query filter because the invoice's registration may still be Pending.
/// </summary>
internal sealed class CheckoutInvoiceContextSpec : Specification<Invoice, CheckoutGatewayInvoiceDto>
{
    /// <param name="eventId">When the request names an event, the invoice must belong to that event (a visitor can have invoices from earlier years).</param>
    public CheckoutInvoiceContextSpec(Guid invoiceId, Guid? eventId = null)
    {
        Query.IgnoreQueryFilters();

        Query.Where(w => w.Id == invoiceId && w.InvoiceCancelled == false && (eventId == null || w.EventId == eventId));

        Query.Select(w => new CheckoutGatewayInvoiceDto(w.Id,
                                                        w.TotalAmount,
                                                        w.ReferenceNumber,
                                                        w.PaymentStatus,
                                                        w.VisitorRegistration.Visitor.FirstName,
                                                        w.VisitorRegistration.Visitor.LastName,
                                                        w.VisitorRegistration.Visitor.MobileNumber,
                                                        w.VisitorRegistration.Visitor.Email));
    }
}
