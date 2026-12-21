using Facets.Core.Kiosks.DTOs;
using Facets.Infrastructure.Kiosks;
using Facets.Infrastructure.PaymentGateways;
using Microsoft.Extensions.Options;
using Facets.Core.Kiosks.Interfaces;
using Facets.Core.Security.AuthPolicies;
using Facets.Core.Security.Claims;
using Facets.Core.Security.Dtos;
using Facets.Core.Security.Interfaces;
using Facets.SharedKernal.Responses;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Facets.Api.Controllers.Kiosks;

/// <summary>
/// Device-facing self-registration kiosk endpoints (B1). When "KioskSecurity:RequireDeviceAuth" is off (the
/// default) a kiosk needs no provisioning (open mode, event/counter resolved server-side); when on, a device
/// token is mandatory. Provisioning is anonymous (it exchanges a
/// one-time code for a device token); every other endpoint requires ONLY the "KioskDevice" policy
/// (the kiosk device-token scheme). A registration is created Pending and finalised only once payment
/// is confirmed — via the card terminal (auto) or the staff-assist fallback (manual reference).
/// </summary>
[Route("api/kiosk")]
[Authorize(policy: ApplicationAuthPolicy.KioskDevice)]
public sealed class KioskController : AppControllerBase
{
    private readonly IKioskDeviceService _kioskDeviceService;
    private readonly IKioskRegistrationService _kioskRegistrationService;
    private readonly IHostEnvironment _hostEnvironment;
    private readonly KioskTerminalSettings _terminalSettings;
    private readonly ISecurityService _securityService;
    private readonly PaymentGatewaySettings _gatewaySettings;

    public KioskController(IKioskDeviceService kioskDeviceService,
                           IKioskRegistrationService kioskRegistrationService,
                           IHostEnvironment hostEnvironment,
                           IOptions<KioskTerminalSettings> terminalSettings,
                           ISecurityService securityService,
                           IOptions<PaymentGatewaySettings> gatewaySettings)
    {
        _securityService = securityService;
        _gatewaySettings = gatewaySettings.Value;
        _kioskDeviceService = kioskDeviceService;
        _kioskRegistrationService = kioskRegistrationService;
        _hostEnvironment = hostEnvironment;
        _terminalSettings = terminalSettings.Value;
    }

    /// <summary>
    /// Anonymous bootstrap for the kiosk page: does it need provisioning, and (open mode) which event and
    /// counter does it run against.
    /// </summary>
    [AllowAnonymous]
    [HttpGet("config")]
    [ProducesResponseType(typeof(ResponseResult<KioskConfigDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult> GetConfig(CancellationToken token)
    {
        if (_kioskDeviceService.DeviceAuthRequired)
            return Ok(new ResponseResult<KioskConfigDto>(new KioskConfigDto(RequireDeviceAuth: true, EventId: null, CounterId: null, Problem: null)));

        var resolution = await _kioskDeviceService.ResolveOpenContext(token);

        return Ok(new ResponseResult<KioskConfigDto>(new KioskConfigDto(RequireDeviceAuth: false,
                                                                         EventId: resolution.Context?.EventId,
                                                                         CounterId: resolution.Context?.RegistrationCounterId,
                                                                         Problem: resolution.Problem)));
    }

    /// <summary>The identity the server resolved for this kiosk (provisioned device, or open mode).</summary>
    [HttpGet("me")]
    [ProducesResponseType(typeof(ResponseResult<KioskIdentityDto>), StatusCodes.Status200OK)]
    public ActionResult GetIdentity()
    {
        var context = GetKioskContext();

        return Ok(new ResponseResult<KioskIdentityDto>(new KioskIdentityDto(context.DeviceId, context.RegistrationCounterId, context.EventId, IsOpenMode)));
    }

    private bool IsOpenMode => User.HasClaim(CustomClaimTypes.KioskOpenMode, "true");

    // Open mode outside Development: manual "staff-assist" payments (a typed reference marks the invoice paid)
    // are disabled - nobody can vouch for the caller.
    private bool StaffAssistBlocked => IsOpenMode && _hostEnvironment.IsDevelopment() is false;

    // Open mode outside Development: the dev fake terminal (approves everything) must never take payments.
    private bool FakeTerminalBlocked => IsOpenMode
                                        && _hostEnvironment.IsDevelopment() is false
                                        && _gatewaySettings.AllowFake is false
                                        && _terminalSettings.IsRealTerminal is false;

    [AllowAnonymous]
    [HttpPost("provision")]
    [ProducesResponseType(typeof(ResponseResult<KioskDeviceProvisionedDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ErrorResponse), StatusCodes.Status400BadRequest)]
    public async Task<ActionResult> Provision([FromBody] ProvisionKioskDeviceDto model)
    {
        var response = await _kioskDeviceService.Provision(model, CancellationToken.None);

        return response.Success ? Ok(response) : UnsuccessfullResponse(response);
    }

    [HttpPost("registrations")]
    [ProducesResponseType(typeof(ResponseResult<KioskRegistrationCreatedDto>), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ErrorResponse), StatusCodes.Status400BadRequest)]
    public async Task<ActionResult> CreateRegistration([FromForm] KioskWalkInRegistrationDto model)
    {
        var response = await _kioskRegistrationService.CreateRegistration(GetKioskContext(), model, CancellationToken.None);

        return response.Success ? Created(string.Empty, response) : UnsuccessfullResponse(response);
    }

    [HttpPost("registrations/{invoiceId}/terminal/start")]
    [ProducesResponseType(typeof(ResponseResult<KioskTerminalSessionDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ErrorResponse), StatusCodes.Status400BadRequest)]
    public async Task<ActionResult> StartTerminalPayment([FromRoute] Guid invoiceId, CancellationToken token)
    {
        if (FakeTerminalBlocked) return NotFound();

        var response = await _kioskRegistrationService.StartTerminalPayment(GetKioskContext(), invoiceId, token);

        return response.Success ? Ok(response) : UnsuccessfullResponse(response);
    }

    [HttpGet("registrations/{invoiceId}/terminal/{sessionId}/status")]
    [ProducesResponseType(typeof(ResponseResult<KioskTerminalStatusDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ErrorResponse), StatusCodes.Status400BadRequest)]
    public async Task<ActionResult> PollTerminalPayment([FromRoute] Guid invoiceId, [FromRoute] string sessionId, CancellationToken token)
    {
        if (FakeTerminalBlocked) return NotFound();

        var response = await _kioskRegistrationService.PollTerminalPayment(GetKioskContext(), invoiceId, sessionId, token);

        return response.Success ? Ok(response) : UnsuccessfullResponse(response);
    }

    [HttpPost("registrations/terminal/{sessionId}/cancel")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<ActionResult> CancelTerminalPayment([FromRoute] string sessionId, CancellationToken token)
    {
        var response = await _kioskRegistrationService.CancelTerminalPayment(GetKioskContext(), sessionId, token);

        return response.Success ? NoContent() : UnsuccessfullResponse(response);
    }

    [HttpPost("registrations/{invoiceId}/staff-assist-payment")]
    [ProducesResponseType(typeof(ResponseResult<KioskStaffAssistResultDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ErrorResponse), StatusCodes.Status400BadRequest)]
    public async Task<ActionResult> StaffAssistPayment([FromRoute] Guid invoiceId, [FromBody] KioskStaffAssistPaymentDto model)
    {
        if (StaffAssistBlocked) return NotFound();

        // Read the device identity FIRST: signing the staff member in (below) replaces the request user.
        var kioskContext = GetKioskContext();

        // Marking a payment as received by hand is a staff action. Whoever is standing at the kiosk is not
        // automatically staff, so a staff member must sign in with an account that may register visitors on-site.
        var staff = await VerifyStaff(model);

        if (staff.Success is false) return UnsuccessfullResponse(staff);

        // Keep who authorised it in the payment reference (audit trail).
        var audited = model with { ReferenceNumber = $"{model.ReferenceNumber.Trim()} [staff:{staff.Data}]", StaffPassword = null };

        var response = await _kioskRegistrationService.StaffAssistFinalise(kioskContext, invoiceId, audited, CancellationToken.None);

        return response.Success ? Ok(response) : UnsuccessfullResponse(response);
    }

    // Signs the staff member in (same checks as the admin login) and requires the on-site registration permission.
    private async Task<ResponseResult<string>> VerifyStaff(KioskStaffAssistPaymentDto model)
    {
        if (string.IsNullOrWhiteSpace(model.StaffUserName) || string.IsNullOrWhiteSpace(model.StaffPassword))
            return new(new Facets.SharedKernal.Exceptions.OperationFailedException("Staff", "Staff sign-in is required to record a payment manually"));

        var auth = await _securityService.AuthenticateUser(new AuthenticateUserDto(model.StaffUserName.Trim(), model.StaffPassword), CancellationToken.None);

        if (auth.Success is false)
            return new(new Facets.SharedKernal.Exceptions.OperationFailedException("Staff", "Staff sign-in failed"));

        bool mayRegister = auth.Data!.Claims.Any(claim => claim.ClaimValue is ApplicationClaimValues.VisitorRegistration.OnsiteRegister
                                                                              or ApplicationClaimValues.SuperAdmin.All);

        if (mayRegister is false)
            return new(new Facets.SharedKernal.Exceptions.OperationFailedException("Staff", "This account is not allowed to record payments"));

        return new(auth.Data.UserName);
    }

    // Builds the authenticated device context from the kiosk principal's claims (set by the kiosk scheme).
    private KioskDeviceContext GetKioskContext()
    {
        Guid deviceId = Guid.Parse(User.FindFirst(CustomClaimTypes.KioskDeviceId)!.Value);
        Guid counterId = Guid.Parse(User.FindFirst(CustomClaimTypes.KioskCounterId)!.Value);
        Guid eventId = Guid.Parse(User.FindFirst(CustomClaimTypes.KioskEventId)!.Value);

        return new KioskDeviceContext(deviceId, counterId, eventId);
    }
}
