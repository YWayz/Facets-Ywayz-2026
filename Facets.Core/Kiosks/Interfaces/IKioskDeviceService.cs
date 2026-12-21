using Facets.Core.Kiosks.DTOs;
using Facets.SharedKernal.Models;
using Facets.SharedKernal.Responses;

namespace Facets.Core.Kiosks.Interfaces;

public interface IKioskDeviceService
{
    /// <summary>Admin: creates a device against a counter and returns its one-time provisioning code ONCE.</summary>
    Task<ResponseResult<KioskDeviceCreatedDto>> CreateDevice(Guid eventId, CreateKioskDeviceDto model, CancellationToken token);

    /// <summary>Admin: lists the devices for an event.</summary>
    Task<ResponseResult<IReadOnlyList<KioskDeviceDto>>> GetDevices(Guid eventId, Paginator paginator, CancellationToken token);

    /// <summary>Admin: revokes a device so its token immediately stops working.</summary>
    Task<ResponseResult> RevokeDevice(Guid eventId, Guid deviceId, CancellationToken token);

    /// <summary>Anonymous: exchanges a one-time provisioning code for a long-lived device token (returned ONCE).</summary>
    Task<ResponseResult<KioskDeviceProvisionedDto>> Provision(ProvisionKioskDeviceDto model, CancellationToken token);

    /// <summary>
    /// Authenticates a raw device token by hash lookup against Active+Provisioned devices and updates
    /// LastSeenAt. Returns the device/counter/event context, or null when the token is invalid/revoked.
    /// </summary>
    Task<KioskDeviceAuthContext?> Authenticate(string rawDeviceToken, CancellationToken token);

    /// <summary>True when kiosks must present a provisioned device token ("KioskSecurity:RequireDeviceAuth").</summary>
    bool DeviceAuthRequired { get; }

    /// <summary>
    /// Open mode only (device auth not required): resolves the event and counter the kiosk runs against.
    /// Explicit settings win; otherwise Development falls back to the newest active event and its first counter.
    /// Outside Development, missing settings yield a Problem (fail closed).
    /// </summary>
    Task<KioskOpenResolution> ResolveOpenContext(CancellationToken token);
}
