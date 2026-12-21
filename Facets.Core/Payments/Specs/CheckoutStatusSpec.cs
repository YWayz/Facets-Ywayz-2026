using Ardalis.Specification;
using Facets.Core.Payments.DTOs;
using Facets.Core.Payments.Entities;
using static Facets.SharedKernal.AppEnums;

namespace Facets.Core.Payments.Specs;

/// <summary>
/// Projects a checkout invoice to its settlement status + registration id for the public success-page
/// poll. Ignores the global query filter because the registration may still be Pending.
/// </summary>
internal sealed class CheckoutStatusSpec : Specification<Invoice, CheckoutStatusDto>
{
    /// <param name="eventId">When the request names an event, the invoice must belong to that event.</param>
    public CheckoutStatusSpec(Guid invoiceId, Guid? eventId = null)
    {
        Query.IgnoreQueryFilters();

        Query.Where(w => w.Id == invoiceId && w.InvoiceCancelled == false && (eventId == null || w.EventId == eventId));

        Query.Select(w => new CheckoutStatusDto(w.PaymentStatus == PaymentStatus.Paid || w.PaymentStatus == PaymentStatus.Free,
                                                w.VisitorRegistrationId));
    }
}
