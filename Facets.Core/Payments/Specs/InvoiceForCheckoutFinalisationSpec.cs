using Ardalis.Specification;
using Facets.Core.Payments.Entities;

namespace Facets.Core.Payments.Specs;

/// <summary>
/// Tracking load of a checkout invoice with everything needed to finalise it: the registration, its
/// attendance schedules (+ their event dates, for the pass-token expiry) and the pass category (for
/// the pass-token category name). Ignores the global query filter so a Pending registration's invoice
/// can be found, and excludes cancelled invoices.
/// </summary>
internal sealed class InvoiceForCheckoutFinalisationSpec : Specification<Invoice>
{
    public InvoiceForCheckoutFinalisationSpec(Guid invoiceId)
    {
        Query.IgnoreQueryFilters();

        Query.Where(w => w.Id == invoiceId && w.InvoiceCancelled == false);

        Query.Include(i => i.VisitorRegistration)
             .ThenInclude(r => r.VisitorAttendanceSchedules)
             .ThenInclude(s => s.EventDate);

        Query.Include(i => i.VisitorRegistration)
             .ThenInclude(r => r.PassCategory);

        Query.AsSplitQuery();
    }
}
