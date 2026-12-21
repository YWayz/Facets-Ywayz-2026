using static Facets.SharedKernal.AppEnums;

namespace Facets.Core.Kiosks.DTOs;

/// <summary>Admin payload to create (register) a kiosk device against a counter.</summary>
public sealed record CreateKioskDeviceDto(string Name, Guid RegistrationCounterId);

/// <summary>
/// Returned ONCE when a device is created. <see cref="ProvisioningCode"/> is the raw one-time code —
/// only its hash is stored, so it can never be shown again.
/// </summary>
public sealed record KioskDeviceCreatedDto(Guid Id,
                                           string Name,
                                           Guid RegistrationCounterId,
                                           string ProvisioningCode,
                                           DateTimeOffset ProvisioningCodeExpiresAt);

/// <summary>Admin list/detail view of a kiosk device. Never exposes any secret or hash.</summary>
public sealed record KioskDeviceDto(Guid Id,
                                    string Name,
                                    Guid RegistrationCounterId,
                                    string? CounterName,
                                    KioskDeviceStatus Status,
                                    bool Provisioned,
                                    DateTimeOffset? LastSeenAt,
                                    DateTimeOffset CreatedOn);

/// <summary>Device payload to exchange a one-time provisioning code for a long-lived device token.</summary>
public sealed record ProvisionKioskDeviceDto(string ProvisioningCode);

/// <summary>
/// Returned ONCE from provisioning. <see cref="DeviceToken"/> is the raw long-lived token the device
/// must persist and send on every call as the <c>X-Kiosk-Token</c> header — only its hash is stored.
/// </summary>
public sealed record KioskDeviceProvisionedDto(Guid DeviceId, Guid RegistrationCounterId, string DeviceToken);

/// <summary>
/// Resolved identity of an authenticated kiosk device, built from a device-token hash lookup against
/// Active+Provisioned devices. Carries the device id and the counter/event it is scoped to.
/// </summary>
public sealed record KioskDeviceAuthContext(Guid DeviceId, Guid RegistrationCounterId, Guid EventId);

/// <summary>
/// The authenticated kiosk device context passed from the controller (read from the kiosk principal's
/// claims) into the kiosk application services.
/// </summary>
public sealed record KioskDeviceContext(Guid DeviceId, Guid RegistrationCounterId, Guid EventId);

/// <summary>
/// Anonymous kiosk bootstrap. <see cref="RequireDeviceAuth"/> tells the page whether it must be provisioned.
/// In open mode (RequireDeviceAuth false) the resolved <see cref="EventId"/>/<see cref="CounterId"/> are returned;
/// <see cref="Problem"/> explains why they could not be resolved.
/// </summary>
public sealed record KioskConfigDto(bool RequireDeviceAuth, Guid? EventId, Guid? CounterId, string? Problem);

/// <summary>The kiosk identity the server resolved for the current request (provisioned device or open mode).</summary>
public sealed record KioskIdentityDto(Guid DeviceId, Guid CounterId, Guid EventId, bool OpenMode);

/// <summary>Result of resolving the open-mode event/counter. Either <see cref="Context"/> or <see cref="Problem"/> is set.</summary>
public sealed record KioskOpenResolution(KioskDeviceAuthContext? Context, string? Problem);
