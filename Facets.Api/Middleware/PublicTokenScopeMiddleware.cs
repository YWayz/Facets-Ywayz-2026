using Facets.SharedKernal;
using Facets.SharedKernal.Helpers;
using Facets.SharedKernal.Responses;
using System.IdentityModel.Tokens.Jwt;
using System.Net;
using System.Security.Claims;

namespace Facets.Api.Middleware;

/// <summary>
/// A visitor who verifies an OTP receives a JWT signed with the same key as staff tokens. Endpoints that
/// carry no specific permission policy only require "an authenticated user", so on their own they would
/// accept a visitor's token (change another user's profile, list a registration's sessions, ...).
/// This confines visitor tokens to the routes the public site really uses; everything else is refused,
/// whatever the endpoint's own attributes say. Staff tokens are not affected.
/// </summary>
public sealed class PublicTokenScopeMiddleware
{
    private const string applicationJSONContentType = "application/json";

    private readonly RequestDelegate _next;

    public PublicTokenScopeMiddleware(RequestDelegate next)
    {
        _next = next;
    }

    public async Task InvokeAsync(HttpContext context)
    {
        if (context.User.Identity?.IsAuthenticated is true
            && IsVisitorToken(context.User)
            && IsAllowedForVisitor(context.Request.Path) is false)
        {
            context.Response.StatusCode = StatusCodes.Status403Forbidden;
            context.Response.ContentType = applicationJSONContentType;

            await context.Response.WriteAsync(Serializer.Serialize(new ErrorResponse()
            {
                Errors = new List<KeyValuePair<string, IEnumerable<string>>>
                {
                    new(nameof(HttpStatusCode.Forbidden), new[] { "Access denied" })
                }
            }));

            return;
        }

        await _next(context);
    }

    // Visitor tokens (OTP-verified identity / contact) are issued with a fixed subject.
    private static bool IsVisitorToken(ClaimsPrincipal user)
    {
        string? subject = user.FindFirst(JwtRegisteredClaimNames.Sub)?.Value ?? user.FindFirst(ClaimTypes.NameIdentifier)?.Value;

        return string.Equals(subject, AppConstants.PublicSite.PublicSiteUserId, StringComparison.Ordinal);
    }

    // What the visitor site legitimately calls: its own API group, the shared lookups, and the
    // payment status poll after the gateway returns.
    internal static bool IsAllowedForVisitor(PathString path)
    {
        string value = path.Value ?? string.Empty;

        if (path.StartsWithSegments($"/api/{APIConstants.APIGroup.Public}", StringComparison.OrdinalIgnoreCase)) return true;

        if (path.StartsWithSegments("/api/lookups", StringComparison.OrdinalIgnoreCase)) return true;

        return path.StartsWithSegments("/api/invoices", StringComparison.OrdinalIgnoreCase)
               && value.EndsWith("/payment-status", StringComparison.OrdinalIgnoreCase);
    }
}
