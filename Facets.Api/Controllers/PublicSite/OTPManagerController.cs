using Facets.Core.Security.AuthPolicies;
using Facets.Core.Security.Dtos;
using Facets.Core.Security.Interfaces;
using Facets.SharedKernal.Responses;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace Facets.Api.Controllers.PublicSite;

[Route($"api/{APIConstants.APIGroup.Public}/otp-manager")]
[Authorize(policy: ApplicationAuthPolicy.PublicSiteUser)]
public sealed class OTPManagerController : PublicAppControllerBase
{
    private readonly IOTPStore _otpStore;

    public OTPManagerController(IOTPStore otpStore)
    {
        _otpStore = otpStore;
    }

    [EnableRateLimiting("otp")]
    [HttpPost("contact/send")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(ResponseResult<string>), StatusCodes.Status200OK)]
    public async Task<ActionResult> GenerateContactOTP([FromBody] GenerateContactOTPDto model)
    {
        var response = await _otpStore.GenerateContactOTP(model, CancellationToken.None);

        return response.Success ? Ok(response) : UnsuccessfullResponse(response);
    }

    [EnableRateLimiting("otp")]
    [HttpPost("contact/verify")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(ResponseResult<PublicUserAuthenticatedDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult> VerifyContactOTP([FromBody] VerifyContactOTPDto model)
    {
        var response = await _otpStore.VerifyContactOTP(model, CancellationToken.None);

        return response.Success ? Ok(response) : UnsuccessfullResponse(response);
    }
}
