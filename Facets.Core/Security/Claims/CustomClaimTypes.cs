namespace Facets.Core.Security.Claims;

public sealed class CustomClaimTypes
{
    public const string Permission = "permission";
    public const string UserTimeZone = "usertimezone";

    // B1: claims carried by an authenticated kiosk device principal.
    public const string KioskDeviceId = "kiosk_device_id";
    public const string KioskCounterId = "kiosk_counter_id";
    public const string KioskEventId = "kiosk_event_id";
    /// <summary>"true" when the principal is the anonymous open-mode kiosk (RequireDeviceAuth is off).</summary>
    public const string KioskOpenMode = "kiosk_open_mode";
}
