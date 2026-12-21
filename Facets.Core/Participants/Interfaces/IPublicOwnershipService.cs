namespace Facets.Core.Participants.Interfaces;

/// <summary>
/// Public-site requests are authorised by an OTP-verified identity (a mobile number, or an ID number in the
/// older flow). Having *a* valid visitor token must not be enough to read or pay for *someone else's*
/// registration: these checks tie the registration/invoice in the URL to the identity the token proves.
/// </summary>
public interface IPublicOwnershipService
{
    Task<bool> OwnsRegistration(Guid registrationId, string? verifiedIdentity, CancellationToken token);

    Task<bool> OwnsInvoice(Guid invoiceId, string? verifiedIdentity, CancellationToken token);
}
