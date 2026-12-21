using System.Security.Claims;
using System.Text.Encodings.Web;
using Facets.Core.Kiosks.DTOs;
using Facets.Core.Kiosks.Interfaces;
using Facets.Core.Security.Claims;
using Microsoft.AspNetCore.Authentication;
using Microsoft.Extensions.Options;

namespace Facets.Api.Authentication.KioskDevice;

public sealed class KioskAuthenticationOptions : AuthenticationSchemeOptions { }

/// <summary>
/// Separate authentication scheme for self-registration kiosks (B1). Reads the raw device token from
/// the <c>X-Kiosk-Token</c> header and validates it by HASH lookup against Active, provisioned devices.
/// On success it builds a principal carrying the device id (also as NameIdentifier, so writes are
/// audited to the device), its counter id and event id, and stamps the resolved event onto the
/// <c>x-facets-event-id</c> request header so the reused registration/invoice services bind to the
/// device's event server-side. This scheme is wired only to the "KioskDevice" policy, so neither the
/// JWT user schemes nor this scheme cross over to each other's endpoints.
/// </summary>
public sealed class KioskAuthenticationHandler : AuthenticationHandler<KioskAuthenticationOptions>
{
    private const string FacetsEventIdHeader = "x-facets-event-id";

    private readonly IKioskDeviceService _kioskDeviceService;

    public KioskAuthenticationHandler(IOptionsMonitor<KioskAuthenticationOptions> options,
                                      ILoggerFactory logger,
                                      UrlEncoder encoder,
                                      IKioskDeviceService kioskDeviceService)
        : base(options, logger, encoder)
    {
        _kioskDeviceService = kioskDeviceService;
    }

    protected override async Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        Request.Headers.TryGetValue(KioskAuthenticationDefaults.TokenHeaderName, out var header);

        string? rawToken = header.ToString();

        KioskDeviceAuthContext? context;
        bool openMode = false;

        if (string.IsNullOrWhiteSpace(rawToken))
        {
            // No device token. When device auth is required this request is simply unauthenticated.
            if (_kioskDeviceService.DeviceAuthRequired) return AuthenticateResult.NoResult();

            // Open mode ("KioskSecurity:RequireDeviceAuth" is off): the kiosk is just a web page with no
            // provisioning; the server decides the event + counter from settings (never from the client).
            var resolution = await _kioskDeviceService.ResolveOpenContext(Request.HttpContext.RequestAborted);

            if (resolution.Context is null) return AuthenticateResult.Fail(resolution.Problem ?? "Kiosk is not configured");

            context = resolution.Context;
            openMode = true;
        }
        else
        {
            // A provisioned device token is always honoured (and must be valid), in either mode.
            context = await _kioskDeviceService.Authenticate(rawToken, Request.HttpContext.RequestAborted);

            if (context is null) return AuthenticateResult.Fail("Invalid or revoked kiosk device token");
        }

        // Bind the reused services to the device's event server-side (never trust a client-sent value).
        Request.Headers[FacetsEventIdHeader] = context.EventId.ToString();

        var claims = new List<Claim>
        {
            new(ClaimTypes.NameIdentifier, context.DeviceId.ToString()),
            new(CustomClaimTypes.KioskDeviceId, context.DeviceId.ToString()),
            new(CustomClaimTypes.KioskCounterId, context.RegistrationCounterId.ToString()),
            new(CustomClaimTypes.KioskEventId, context.EventId.ToString()),
        };

        if (openMode) claims.Add(new Claim(CustomClaimTypes.KioskOpenMode, "true"));

        var identity = new ClaimsIdentity(claims, KioskAuthenticationDefaults.SchemeName);
        var principal = new ClaimsPrincipal(identity);
        var ticket = new AuthenticationTicket(principal, KioskAuthenticationDefaults.SchemeName);

        return AuthenticateResult.Success(ticket);
    }
}
