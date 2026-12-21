using Facets.Core.Kiosks.DTOs;
using Facets.Core.Kiosks.Interfaces;
using Facets.Core.Security.AuthPolicies;
using Facets.SharedKernal.Models;
using Facets.SharedKernal.Responses;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Facets.Api.Controllers.V1.Kiosks;

/// <summary>
/// Admin management of self-registration kiosk devices (B1). Reuses the registration-counter claims,
/// since a kiosk device is bound to a counter. Creating a device returns its one-time provisioning
/// code ONCE; only the hash is stored. Revoking a device immediately stops its token working.
/// </summary>
[Route("api/events/{eventId}/kiosk-devices")]
public sealed class KioskDevicesController : AdminAppControllerBase
{
    private readonly IKioskDeviceService _kioskDeviceService;

    public KioskDevicesController(IKioskDeviceService kioskDeviceService)
    {
        _kioskDeviceService = kioskDeviceService;
    }

    [HttpPost]
    [Authorize(policy: ApplicationAuthPolicy.RegistrationCounterPolicy.Create)]
    [ProducesResponseType(typeof(ResponseResult<KioskDeviceCreatedDto>), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ErrorResponse), StatusCodes.Status400BadRequest)]
    public async Task<ActionResult> CreateDevice([FromRoute] Guid eventId, [FromBody] CreateKioskDeviceDto model)
    {
        var response = await _kioskDeviceService.CreateDevice(eventId, model, CancellationToken.None);

        return response.Success ? Created(string.Empty, response) : UnsuccessfullResponse(response);
    }

    [HttpGet]
    [Authorize(policy: ApplicationAuthPolicy.RegistrationCounterPolicy.View)]
    [ProducesResponseType(typeof(ResponseResult<IReadOnlyList<KioskDeviceDto>>), StatusCodes.Status200OK)]
    public async Task<ActionResult> GetDevices([FromRoute] Guid eventId, [FromQuery] Paginator paginator, CancellationToken token)
    {
        var response = await _kioskDeviceService.GetDevices(eventId, paginator, token);

        return response.Success ? Ok(response) : UnsuccessfullResponse(response);
    }

    [HttpPut("{deviceId}/revoke")]
    [Authorize(policy: ApplicationAuthPolicy.RegistrationCounterPolicy.Edit)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(typeof(ErrorResponse), StatusCodes.Status404NotFound)]
    public async Task<ActionResult> RevokeDevice([FromRoute] Guid eventId, [FromRoute] Guid deviceId)
    {
        var response = await _kioskDeviceService.RevokeDevice(eventId, deviceId, CancellationToken.None);

        return response.Success ? NoContent() : UnsuccessfullResponse(response);
    }
}
