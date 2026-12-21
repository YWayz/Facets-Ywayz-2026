using Ardalis.Specification;
using Facets.Core.Payments.Entities;

namespace Facets.Core.Payments.Specs;

/// <summary>
/// Projects the invoice reference number for a registration (A3 pass document). The invoice global
/// query filter already excludes cancelled invoices; the newest matching invoice is taken.
/// </summary>
internal sealed class PassReferenceNumberByRegistrationSpec : Specification<Invoice, string>
{
    public PassReferenceNumberByRegistrationSpec(Guid registrationId)
    {
        Query.Where(w => w.VisitorRegistrationId == registrationId)
             .OrderByDescending(w => w.CreatedOn);

        Query.Select(s => s.ReferenceNumber);
    }
}
