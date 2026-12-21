using Ardalis.Specification;
using Facets.Core.Payments.Entities;

namespace Facets.Core.Payments.Specs;

/// <summary>The (not cancelled) invoices of the given registrations, newest first: the reference number and amount for the email receipt.</summary>
internal sealed class InvoicesForRegistrationsSpec : Specification<Invoice>
{
    public InvoicesForRegistrationsSpec(IReadOnlyCollection<Guid> registrationIds)
    {
        Query.Where(i => registrationIds.Contains(i.VisitorRegistrationId) && i.InvoiceCancelled == false);

        Query.OrderByDescending(i => i.CreatedOn);
    }
}
