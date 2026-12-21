using Facets.Core.Participants.Interfaces;
using Facets.Core.Participants.Specs;
using Facets.Core.Payments.Interfaces;
using Facets.Core.Visitors.Interfaces;
using Facets.SharedKernal.Helpers;

namespace Facets.Core.Participants.Services;

internal sealed class PublicOwnershipService : IPublicOwnershipService
{
    private readonly IVisitorRegistrationRepository _visitorRegistrationRepository;
    private readonly IInvoiceRepository _invoiceRepository;

    public PublicOwnershipService(IVisitorRegistrationRepository visitorRegistrationRepository, IInvoiceRepository invoiceRepository)
    {
        _visitorRegistrationRepository = visitorRegistrationRepository;
        _invoiceRepository = invoiceRepository;
    }

    public async Task<bool> OwnsRegistration(Guid registrationId, string? verifiedIdentity, CancellationToken token)
    {
        if (string.IsNullOrWhiteSpace(verifiedIdentity)) return false;

        var owner = await _visitorRegistrationRepository.GetProjectedRegistrationBySpec(new RegistrationOwnerSpec(registrationId), token);

        return Matches(owner, verifiedIdentity);
    }

    public async Task<bool> OwnsInvoice(Guid invoiceId, string? verifiedIdentity, CancellationToken token)
    {
        if (string.IsNullOrWhiteSpace(verifiedIdentity)) return false;

        var owner = await _invoiceRepository.GetProjectedInvoiceBySpec(new InvoiceOwnerSpec(invoiceId), token);

        return Matches(owner, verifiedIdentity);
    }

    // The identity is a mobile number (contact OTP) or the NIC/passport number (identity OTP).
    private static bool Matches(VisitorOwnerDto? owner, string identity)
    {
        if (owner is null) return false;

        identity = identity.Trim();

        if (string.Equals(owner.NICNumber, identity, StringComparison.OrdinalIgnoreCase)) return true;

        if (string.Equals(owner.PassportNumber, identity, StringComparison.OrdinalIgnoreCase)) return true;

        return SameMobile(owner.MobileNumber, identity);
    }

    // The full international number must match: the last digits alone are not proof (a number from another
    // country can end in the same digits as a Sri Lankan one).
    private static bool SameMobile(string stored, string supplied) => ContactValidation.SameMobile(stored, supplied);
}
