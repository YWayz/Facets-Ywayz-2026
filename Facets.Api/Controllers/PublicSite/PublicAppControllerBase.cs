using Microsoft.AspNetCore.Mvc;
using System.Security.Claims;

namespace Facets.Api.Controllers.PublicSite;

[ApiExplorerSettings(GroupName = APIConstants.APIGroup.Public)]
public abstract class PublicAppControllerBase : AppControllerBase
{
    /// <summary>
    /// The identity the visitor proved with an OTP: a mobile number (contact OTP) or an ID number (identity
    /// OTP). It comes from the signed token only - never from the request body or URL.
    /// </summary>
    protected string? VerifiedIdentity => User.FindFirst("name")?.Value ?? User.FindFirst(ClaimTypes.Name)?.Value;
}
