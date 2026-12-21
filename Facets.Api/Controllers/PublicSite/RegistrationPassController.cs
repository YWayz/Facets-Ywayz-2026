using Facets.Core.Participants.Interfaces;
using Facets.Core.Passes.DTOs;
using Facets.Core.Passes.Interfaces;
using Facets.Core.Security.AuthPolicies;
using Facets.Core.Wallets.DTOs;
using Facets.Core.Wallets.Interfaces;
using Facets.SharedKernal.Responses;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Facets.Api.Controllers.PublicSite;

/// <summary>
/// Pass delivery for the public site (Checkpoint A3): PDF download and mobile wallet passes. Additive;
/// requires the verified-contact public-site JWT. Wallet endpoints return 404 while their feature
/// flags are off (the default).
/// </summary>
[Route($"api/{APIConstants.APIGroup.Public}/registrations")]
[Authorize(policy: ApplicationAuthPolicy.PublicSiteUser)]
public sealed class RegistrationPassController : PublicAppControllerBase
{
    private readonly IPassDocumentService _passDocumentService;
    private readonly IWalletPassService _walletPassService;
    private readonly IPublicOwnershipService _ownership;

    public RegistrationPassController(IPassDocumentService passDocumentService, IWalletPassService walletPassService, IPublicOwnershipService ownership)
    {
        _passDocumentService = passDocumentService;
        _walletPassService = walletPassService;
        _ownership = ownership;
    }

    [HttpGet("{registrationId}/pass")]
    [ProducesResponseType(typeof(ResponseResult<PassViewDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ErrorResponse), StatusCodes.Status404NotFound)]
    public async Task<ActionResult> GetPassView([FromRoute] Guid registrationId, CancellationToken token)
    {
        if (await _ownership.OwnsRegistration(registrationId, VerifiedIdentity, token) is false) return NotYours(registrationId);

        var response = await _passDocumentService.GetPassView(registrationId, token);

        return response.Success ? Ok(response) : UnsuccessfullResponse(response);
    }

    [HttpGet("{registrationId}/pass.pdf")]
    [ProducesResponseType(typeof(FileContentResult), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ErrorResponse), StatusCodes.Status404NotFound)]
    public async Task<ActionResult> DownloadPassPdf([FromRoute] Guid registrationId, CancellationToken token)
    {
        if (await _ownership.OwnsRegistration(registrationId, VerifiedIdentity, token) is false) return NotYours(registrationId);

        var response = await _passDocumentService.GeneratePassPdf(registrationId, token);

        if (response.Success is false) return UnsuccessfullResponse(response);

        var pass = response.Data!;

        return File(pass.Content, pass.ContentType, pass.FileName);
    }

    [HttpGet("{registrationId}/wallet/apple")]
    [ProducesResponseType(typeof(FileContentResult), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ErrorResponse), StatusCodes.Status404NotFound)]
    public async Task<ActionResult> GetAppleWalletPass([FromRoute] Guid registrationId, CancellationToken token)
    {
        if (await _ownership.OwnsRegistration(registrationId, VerifiedIdentity, token) is false) return NotYours(registrationId);

        var response = await _walletPassService.GenerateAppleWalletPass(registrationId, token);

        return response.Success ? WalletResult(response) : UnsuccessfullResponse(response);
    }

    [HttpGet("{registrationId}/wallet/google")]
    [ProducesResponseType(typeof(ResponseResult<WalletPassDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ErrorResponse), StatusCodes.Status404NotFound)]
    public async Task<ActionResult> GetGoogleWalletPass([FromRoute] Guid registrationId, CancellationToken token)
    {
        if (await _ownership.OwnsRegistration(registrationId, VerifiedIdentity, token) is false) return NotYours(registrationId);

        var response = await _walletPassService.GenerateGoogleWalletPass(registrationId, token);

        return response.Success ? WalletResult(response) : UnsuccessfullResponse(response);
    }

    // A visitor may only open their own pass. Answer exactly like "no such pass" so registration ids cannot be probed.
    private ActionResult NotYours(Guid registrationId) =>
        UnsuccessfullResponse(new ResponseResult<PassViewDto>(new Facets.SharedKernal.Exceptions.NotFoundException(nameof(registrationId), "Pass", registrationId)));

    // A wallet pass is either a downloadable file (Apple .pkpass) or a save link (Google). Shape the
    // HTTP response accordingly once a real integration starts returning data.
    private ActionResult WalletResult(ResponseResult<WalletPassDto> response)
    {
        var pass = response.Data!;

        if (pass.Content is not null && string.IsNullOrWhiteSpace(pass.ContentType) is false)
            return File(pass.Content, pass.ContentType!, pass.FileName);

        return Ok(response);
    }
}
