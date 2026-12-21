using Ardalis.Specification;
using Facets.Core.Participants.Entities;
using Facets.Core.Payments.Entities;

namespace Facets.Core.Participants.Specs;

/// <summary>The identifiers a visitor can prove ownership with (mobile verified by OTP, or the ID number).</summary>
internal sealed record VisitorOwnerDto(string MobileNumber, string? NICNumber, string? PassportNumber);

/// <summary>Owner of a registration (including Pending ones hidden by the query filter).</summary>
internal sealed class RegistrationOwnerSpec : Specification<VisitorRegistration, VisitorOwnerDto>
{
    public RegistrationOwnerSpec(Guid registrationId)
    {
        Query.IgnoreQueryFilters();

        Query.Where(w => w.Id == registrationId);

        Query.Select(w => new VisitorOwnerDto(w.Visitor.MobileNumber, w.Visitor.NICNumber, w.Visitor.PassportNumber));
    }
}

/// <summary>Owner of an invoice, via its registration's visitor.</summary>
internal sealed class InvoiceOwnerSpec : Specification<Invoice, VisitorOwnerDto>
{
    public InvoiceOwnerSpec(Guid invoiceId)
    {
        Query.IgnoreQueryFilters();

        Query.Where(w => w.Id == invoiceId);

        Query.Select(w => new VisitorOwnerDto(w.VisitorRegistration.Visitor.MobileNumber,
                                              w.VisitorRegistration.Visitor.NICNumber,
                                              w.VisitorRegistration.Visitor.PassportNumber));
    }
}
