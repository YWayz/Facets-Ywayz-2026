using Facets.Core.Participants.DTOs;
using Facets.Core.Participants.Interfaces;
using Facets.Core.Passes.DTOs;
using Facets.Core.Security.AuthPolicies;
using Facets.SharedKernal.Responses;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Facets.Api.Controllers.V1.Passes;

[Route("api/visitor-passes")]
public sealed class VisitorPassesController : AdminAppControllerBase
{
    private readonly IEventVisitorService _eventVisitorService;

    public VisitorPassesController(IEventVisitorService eventVisitorService)
    {
        _eventVisitorService = eventVisitorService;
    }

    [HttpGet("template/{eventId}/{visitorId}/{eventDateId}")]
    [Authorize(policy: ApplicationAuthPolicy.PassGenerationPolicy.VisitorPassGeneration)]
    [ProducesResponseType(typeof(ResponseResult<VisitorPassTemplateDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult> GetVisitorPassGenerationTemplate([FromRoute] Guid eventId, [FromRoute] Guid visitorId, [FromRoute] Guid eventDateId, CancellationToken token)
    {
        var response = await _eventVisitorService.GetVisitorPassGenerationTemplate(eventId, visitorId, eventDateId, token);
        return response.Success ? Ok(response) : UnsuccessfullResponse(response);
    }

    /// <summary>The data for the printed counter pass (redesigned 92 x 140 mm badge): names, ID, pass type and colour, valid days, reference and photo.</summary>
    [HttpGet("card/{eventId}/{visitorId}/{eventDateId}")]
    [Authorize(policy: ApplicationAuthPolicy.PassGenerationPolicy.VisitorPassGeneration)]
    [ProducesResponseType(typeof(ResponseResult<VisitorPassCardDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult> GetVisitorPassCard([FromRoute] Guid eventId, [FromRoute] Guid visitorId, [FromRoute] Guid eventDateId, CancellationToken token)
    {
        var response = await _eventVisitorService.GetVisitorPassCard(eventId, visitorId, eventDateId, token);
        return response.Success ? Ok(response) : UnsuccessfullResponse(response);
    }

    [HttpPut("verify-qr/pavilion-session")]
    [ProducesResponseType(typeof(ResponseResult<QRVerifiedVisitorDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult> VerifyPavilionSessionByQR([FromBody] VisitorPavilionPassVerificationDto model)
    {
        var response = await _eventVisitorService.VerifyPavilionPass(model, CancellationToken.None);

        return response.Success ? Ok(response) : UnsuccessfullResponse(response);
    }

    [HttpPut("verify-token")]
    [ProducesResponseType(typeof(ResponseResult<PassVerificationResultDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult> VerifyByToken([FromBody] VerifyPassTokenDto model)
    {
        var response = await _eventVisitorService.VerifyPassToken(model, CancellationToken.None);

        return response.Success ? Ok(response) : UnsuccessfullResponse(response);
    }

    /// <summary>Finds who a signed pass token belongs to (no attendance is recorded); used by the pass generation "Scan QR".</summary>
    [HttpPut("resolve-token")]
    [Authorize(policy: ApplicationAuthPolicy.PassGenerationPolicy.PassGenerationView)]
    [ProducesResponseType(typeof(ResponseResult<ResolvedPassTokenDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult> ResolveToken([FromBody] VerifyPassTokenDto model)
    {
        var response = await _eventVisitorService.ResolvePassToken(model, CancellationToken.None);

        return response.Success ? Ok(response) : UnsuccessfullResponse(response);
    }

    /// <summary>
    /// A3: ensures the registration carries a signed pass token (issuing one when missing) and returns
    /// it, so the printed counter/admin pass QR can encode the signed token instead of plain JSON. The
    /// fabric/canvas rendering is unchanged; swapping the admin QR to use this token is a follow-up.
    /// </summary>
    [HttpGet("pass-token/{registrationId}")]
    [Authorize(policy: ApplicationAuthPolicy.PassGenerationPolicy.VisitorPassGeneration)]
    [ProducesResponseType(typeof(ResponseResult<string>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ResponseResult), StatusCodes.Status404NotFound)]
    public async Task<ActionResult> GetPassToken([FromRoute] Guid registrationId, CancellationToken token)
    {
        var response = await _eventVisitorService.EnsurePassToken(registrationId, token);

        return response.Success ? Ok(response) : UnsuccessfullResponse(response);
    }

    /// <summary>
    /// Counter/admin pass print: the signed pass token for the registration that owns this attendance
    /// schedule (issued if missing), so the printed badge QR is the one the gate accepts.
    /// </summary>
    [HttpGet("pass-token/by-schedule/{attendanceScheduleId}")]
    [Authorize(policy: ApplicationAuthPolicy.PassGenerationPolicy.VisitorPassGeneration)]
    [ProducesResponseType(typeof(ResponseResult<string>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ResponseResult), StatusCodes.Status404NotFound)]
    public async Task<ActionResult> GetPassTokenByAttendanceSchedule([FromRoute] Guid attendanceScheduleId, CancellationToken token)
    {
        var response = await _eventVisitorService.EnsurePassTokenForAttendanceSchedule(attendanceScheduleId, token);

        return response.Success ? Ok(response) : UnsuccessfullResponse(response);
    }
}