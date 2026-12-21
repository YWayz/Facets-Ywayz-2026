using Facets.Core.Participants.DTOs;
using Facets.Core.Participants.Interfaces;
using Facets.Core.Security.AuthPolicies;
using Facets.SharedKernal.Responses;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Facets.Api.Controllers.V1.Passes;

/// <summary>
/// One-off: re-sends the new registration email (new template, QR code, buyer flyer) to registrations made on the old system.
/// Super admin only. A dry run is the default; a real send needs dryRun=false AND confirm=true. See PassReissueService.
/// </summary>
[Route("api/pass-reissue")]
[Authorize(policy: ApplicationAuthPolicy.HasAccessToEvent)]
public sealed class PassReissueController : AdminAppControllerBase
{
    private readonly IPassReissueService _passReissueService;

    public PassReissueController(IPassReissueService passReissueService)
    {
        _passReissueService = passReissueService;
    }

    [HttpPost]
    [Authorize(policy: ApplicationAuthPolicy.SuperAdminOnly)]
    [ProducesResponseType(typeof(ResponseResult<PassReissueResultDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ErrorResponse), StatusCodes.Status400BadRequest)]
    public async Task<ActionResult> Reissue([FromBody] PassReissueRequestDto model, CancellationToken token)
    {
        var response = await _passReissueService.Reissue(model ?? new PassReissueRequestDto(), token);

        return response.Success ? Ok(response) : UnsuccessfullResponse(response);
    }
}
