using Facets.Core.Gates.DTOs;
using Facets.Core.Gates.Interfaces;
using Facets.Core.Security.AuthPolicies;
using Facets.SharedKernal.Responses;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Facets.Api.Controllers.V1.Gates;

/// <summary>
/// Checkpoint C: gate entry/exit scanning. Reuses the existing pass-verification claim
/// (<see cref="ApplicationAuthPolicy.PassGenerationPolicy.PassVerification"/>) — no new permission
/// claims, so no seed changes are needed. Every scan returns a structured 200 result and logs a
/// GateEvent (including failures); the gate warns but never blocks.
/// </summary>
[Route("api/gate")]
public sealed class GateController : AdminAppControllerBase
{
    private readonly IGateService _gateService;

    public GateController(IGateService gateService)
    {
        _gateService = gateService;
    }

    [HttpPost("scan")]
    [Authorize(policy: ApplicationAuthPolicy.PassGenerationPolicy.PassVerification)]
    [ProducesResponseType(typeof(ResponseResult<GateScanResultDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ErrorResponse), StatusCodes.Status400BadRequest)]
    public async Task<ActionResult> Scan([FromBody] GateScanDto model, CancellationToken token)
    {
        var response = await _gateService.Scan(model, token);

        return response.Success ? Ok(response) : UnsuccessfullResponse(response);
    }

    [HttpGet("scans/recent")]
    [Authorize(policy: ApplicationAuthPolicy.PassGenerationPolicy.PassVerification)]
    [ProducesResponseType(typeof(ResponseResult<IReadOnlyList<GateRecentScanDto>>), StatusCodes.Status200OK)]
    public async Task<ActionResult> GetRecentScans(CancellationToken token, [FromQuery] string? gate = null, [FromQuery] int take = 20)
    {
        var response = await _gateService.GetRecentScans(gate, take, token);

        return response.Success ? Ok(response) : UnsuccessfullResponse(response);
    }

    [HttpGet("counts")]
    [Authorize(policy: ApplicationAuthPolicy.PassGenerationPolicy.PassVerification)]
    [ProducesResponseType(typeof(ResponseResult<GateCountsDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult> GetCounts(CancellationToken token, [FromQuery] string? gate = null)
    {
        var response = await _gateService.GetCounts(gate, token);

        return response.Success ? Ok(response) : UnsuccessfullResponse(response);
    }
}
