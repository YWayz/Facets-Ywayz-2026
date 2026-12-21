using Facets.SharedKernal.Interfaces;
using Facets.SharedKernal.Models;

namespace Facets.Core.Security.Entities;

public sealed class PassToken : EntityBase, ICreatedAudit
{
    public DateTimeOffset CreatedOn { get; set; }
    public string? CreatedBy { get; set; }

    public string Jti { get; private set; } = null!;
    public Guid VisitorRegistrationId { get; private set; }
    public Guid EventId { get; private set; }
    public DateTimeOffset ExpiresAt { get; private set; }
    public bool Revoked { get; private set; }
    public DateTimeOffset? RevokedAt { get; private set; }
    public string? RevokedReason { get; private set; }

    private PassToken() { }

    public PassToken(string jti, Guid visitorRegistrationId, Guid eventId, DateTimeOffset expiresAt)
    {
        Jti = jti;
        VisitorRegistrationId = visitorRegistrationId;
        EventId = eventId;
        ExpiresAt = expiresAt;
    }

    public void Revoke(string? reason)
    {
        Revoked = true;
        RevokedAt = DateTimeOffset.UtcNow;
        RevokedReason = reason;
    }
}
