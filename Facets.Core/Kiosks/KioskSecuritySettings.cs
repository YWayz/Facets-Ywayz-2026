namespace Facets.Core.Kiosks;

/// <summary>
/// Bound from the "KioskSecurity" configuration section.
///
/// <see cref="RequireDeviceAuth"/> is OFF by default so a developer (or any browser) can open /kiosk with
/// no provisioning. Turn it ON in Azure (KioskSecurity__RequireDeviceAuth=true) to require every kiosk to
/// present a provisioned device token (admin creates the device via Swagger, the kiosk enters the one-time code).
///
/// While it is OFF the kiosk runs in "open mode": the event and counter come from <see cref="EventId"/> /
/// <see cref="CounterId"/> if set, otherwise (Development only) the newest active event and its first
/// counter. Outside Development, open mode with no explicit EventId + CounterId refuses to work, and the
/// staff-assist payment and the fake card terminal are disabled.
/// </summary>
public sealed class KioskSecuritySettings
{
    public bool RequireDeviceAuth { get; set; }

    public Guid? EventId { get; set; }

    public Guid? CounterId { get; set; }
}
