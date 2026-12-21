using Facets.Api.Authentication.KioskDevice;
using Facets.Core.Security.AuthPolicies;
using Facets.Core.Security.Claims;
using Microsoft.AspNetCore.Authorization;

namespace Facets.Api.Policies;

/// <summary>
/// Registers the "KioskDevice" policy. It authenticates ONLY against the kiosk device-token scheme, so
/// the normal user/JWT schemes cannot satisfy it; and because the scheme is referenced by no other
/// policy, the kiosk token grants no access to non-kiosk endpoints.
/// </summary>
public sealed class KioskPolicies : IAuthPolicyApplyer
{
    public void Apply(AuthorizationOptions options)
    {
        options.AddPolicy(ApplicationAuthPolicy.KioskDevice, policy =>
        {
            policy.AuthenticationSchemes.Clear();
            policy.AuthenticationSchemes.Add(KioskAuthenticationDefaults.SchemeName);
            policy.RequireAuthenticatedUser();
            policy.RequireClaim(CustomClaimTypes.KioskDeviceId);
        });
    }
}
