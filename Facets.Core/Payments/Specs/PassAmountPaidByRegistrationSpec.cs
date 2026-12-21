using Ardalis.Specification;
using Facets.Core.Payments.Entities;
using static Facets.SharedKernal.AppEnums;

namespace Facets.Core.Payments.Specs;

/// <summary>
/// Projects the amount actually paid on a registration's newest settled invoice (pass page receipt).
/// Returns null when there is no Paid invoice (e.g. a free pass), so the page shows "Complimentary".
/// </summary>
internal sealed class PassAmountPaidByRegistrationSpec : Specification<Invoice, decimal?>
{
    public PassAmountPaidByRegistrationSpec(Guid registrationId)
    {
        Query.Where(w => w.VisitorRegistrationId == registrationId && w.PaymentStatus == PaymentStatus.Paid)
             .OrderByDescending(w => w.CreatedOn);

        Query.Select(s => (decimal?)s.TotalAmount);
    }
}
