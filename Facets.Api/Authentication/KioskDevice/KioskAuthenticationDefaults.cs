using Facets.Core.Security.AuthPolicies;

namespace Facets.Api.Authentication.KioskDevice;

public static class KioskAuthenticationDefaults
{
    /// <summary>The dedicated kiosk device-token authentication scheme (kept === the policy name).</summary>
    public const string SchemeName = ApplicationAuthPolicy.KioskDevice;

    /// <summary>The request header carrying the raw long-lived device token.</summary>
    public const string TokenHeaderName = "X-Kiosk-Token";
}
