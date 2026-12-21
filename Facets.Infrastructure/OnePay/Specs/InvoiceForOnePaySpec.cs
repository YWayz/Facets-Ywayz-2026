using Ardalis.Specification;
using Facets.Core.Payments.Entities;
using Facets.Infrastructure.OnePay.DTOs;

namespace Facets.Infrastructure.OnePay.Specs;

internal sealed class InvoiceForOnePaySpec : Specification<Invoice, OnePayInvoiceDto>
{
    public InvoiceForOnePaySpec(Guid invoiceId)
    {
        // An online checkout invoice belongs to a registration that is still Pending (hidden by the global query filter until the payment
        // is confirmed), so the filters are ignored here, as in the other checkout lookups. A cancelled invoice is still excluded.
        Query.IgnoreQueryFilters();

        Query.Where(w => w.Id == invoiceId && w.InvoiceCancelled == false && w.VisitorRegistration.IsDeleted == false);

        Query.Select(w => new OnePayInvoiceDto(w.Id, 
                                               w.TotalAmount, 
                                               w.ReferenceNumber,
                                               w.VisitorRegistration.Visitor.FirstName,
                                               w.VisitorRegistration.Visitor.LastName,
                                               w.VisitorRegistration.Visitor.MobileNumber,
                                               w.VisitorRegistration.Visitor.Email!));
    }
}