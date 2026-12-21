using Facets.Core.Counters.Entities;
using Facets.SharedKernal.Exceptions;
using Facets.SharedKernal.Interfaces;
using Facets.SharedKernal.Models;
using Facets.SharedKernal.Responses;
using static Facets.SharedKernal.AppEnums;

namespace Facets.Core.Kiosks.Entities;

/// <summary>
/// A self-registration kiosk device (Checkpoint B1). A device is created by an admin against a single
/// <see cref="VisitorRegistrationCounter"/> and handed a one-time provisioning code. The device later
/// exchanges that code (<c>api/kiosk/provision</c>) for a long-lived device token; only the SHA-256
/// hashes of both the provisioning code and the device token are ever stored — the raw secrets are
/// returned to the caller exactly once and never persisted. A device is server-revocable
/// (<see cref="KioskDeviceStatus.Revoked"/>) which immediately stops its token working.
/// </summary>
public sealed class KioskDevice : EntityBase, ICreatedAudit, IUpdatedAudit
{
    public DateTimeOffset CreatedOn { get; set; }
    public string? CreatedBy { get; set; }
    public DateTimeOffset? UpdatedOn { get; set; }
    public string? UpdatedBy { get; set; }

    public string Name { get; private set; } = null!;

    /// <summary>SHA-256 hash (hex) of the long-lived device token. Null until the device is provisioned.</summary>
    public string? HashedDeviceToken { get; private set; }

    /// <summary>The counter this device holds; kiosk revenue is attributed to it on the invoice.</summary>
    public Guid RegistrationCounterId { get; private set; }
    public VisitorRegistrationCounter RegistrationCounter { get; private set; } = null!;

    public KioskDeviceStatus Status { get; private set; } = KioskDeviceStatus.Active;

    public DateTimeOffset? LastSeenAt { get; private set; }

    // --- One-time provisioning ---
    /// <summary>SHA-256 hash (hex) of the one-time provisioning code. Cleared once the device is provisioned.</summary>
    public string? ProvisioningCodeHash { get; private set; }
    public DateTimeOffset? ProvisioningCodeExpiresAt { get; private set; }
    public bool Provisioned { get; private set; }

    private KioskDevice() { }

    public KioskDevice(string name, Guid registrationCounterId, string provisioningCodeHash, DateTimeOffset provisioningCodeExpiresAt)
    {
        Name = name;
        RegistrationCounterId = registrationCounterId;
        Status = KioskDeviceStatus.Active;
        Provisioned = false;
        ProvisioningCodeHash = provisioningCodeHash;
        ProvisioningCodeExpiresAt = provisioningCodeExpiresAt;
    }

    /// <summary>
    /// Completes one-time provisioning: validates the provisioning state, stores only the HASH of the
    /// freshly generated device token and marks the device provisioned. The raw token is handled by the
    /// caller and never reaches this entity.
    /// </summary>
    public ResponseResult Provision(string hashedDeviceToken, DateTimeOffset now)
    {
        if (Status is KioskDeviceStatus.Revoked)
            return new(new OperationFailedException(nameof(Status), "Kiosk device has been revoked"));

        if (Provisioned)
            return new(new OperationFailedException(nameof(Provisioned), "Kiosk device has already been provisioned"));

        if (ProvisioningCodeExpiresAt is null || ProvisioningCodeExpiresAt < now)
            return new(new OperationFailedException(nameof(ProvisioningCodeExpiresAt), "Provisioning code has expired"));

        HashedDeviceToken = hashedDeviceToken;
        Provisioned = true;

        // The one-time code is spent; never leave it usable.
        ProvisioningCodeHash = null;
        ProvisioningCodeExpiresAt = null;

        return new();
    }

    public void Revoke()
    {
        Status = KioskDeviceStatus.Revoked;
    }

    public void MarkSeen(DateTimeOffset at) => LastSeenAt = at;
}
