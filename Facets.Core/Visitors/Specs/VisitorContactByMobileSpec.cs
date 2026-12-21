using Ardalis.Specification;
using Facets.Core.Visitors.Entities;

namespace Facets.Core.Visitors.Specs;

/// <summary>What the contact OTP needs to know about a visitor that may already own this mobile number.</summary>
internal sealed record VisitorContactDto(string MobileNumber, string? Email);

/// <summary>
/// Candidates whose stored mobile ends with the same last digits. The database cannot compare "0771234567" with
/// "+94771234567" as the same number, so the caller narrows these down with the full international comparison.
/// </summary>
internal sealed class VisitorContactByMobileSuffixSpec : Specification<Visitor, VisitorContactDto>
{
    public VisitorContactByMobileSuffixSpec(string lastDigits)
    {
        Query.IgnoreQueryFilters();

        Query.Where(w => w.MobileNumber.EndsWith(lastDigits));

        Query.Select(s => new VisitorContactDto(s.MobileNumber, s.Email));
    }
}
