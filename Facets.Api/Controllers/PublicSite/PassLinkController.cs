using Facets.Core.Passes.DTOs;
using Facets.Core.Passes.Interfaces;
using Facets.Core.Security.Interfaces;
using Facets.SharedKernal.Exceptions;
using Facets.SharedKernal.Responses;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using static Facets.SharedKernal.AppEnums;

namespace Facets.Api.Controllers.PublicSite;

/// <summary>
/// Opens a visitor's pass from the link in the confirmation email. The visitor is not signed in on
/// the device where they read their email (usually a phone), so these endpoints do not use the
/// verified-contact login: the signed pass token is the credential. It is already the visitor's entry
/// credential (it is the QR code, and is attached to that same email), is unguessable, expires after
/// the last event day and can be revoked. The token travels in the request body, not the URL, so it is
/// not written to server access logs. Any problem with the token returns the same generic not-found.
/// </summary>
[Route($"api/{APIConstants.APIGroup.Public}/pass-links")]
[AllowAnonymous]
public sealed class PassLinkController : PublicAppControllerBase
{
    private readonly IPassTokenService _passTokenService;
    private readonly IPassDocumentService _passDocumentService;

    public PassLinkController(IPassTokenService passTokenService, IPassDocumentService passDocumentService)
    {
        _passTokenService = passTokenService;
        _passDocumentService = passDocumentService;
    }

    public sealed record PassLinkRequest(string? Token);

    [HttpPost("view")]
    [ProducesResponseType(typeof(ResponseResult<PassViewDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ErrorResponse), StatusCodes.Status404NotFound)]
    public async Task<ActionResult> View([FromBody] PassLinkRequest request, CancellationToken token)
    {
        var registrationId = await ResolveRegistrationId(request.Token, token);

        if (registrationId is null) return UnsuccessfullResponse(LinkNotFound<PassViewDto>());

        var response = await _passDocumentService.GetPassView(registrationId.Value, token);

        return response.Success ? Ok(response) : UnsuccessfullResponse(LinkNotFound<PassViewDto>());
    }

    [HttpPost("pdf")]
    [ProducesResponseType(typeof(FileContentResult), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ErrorResponse), StatusCodes.Status404NotFound)]
    public async Task<ActionResult> Pdf([FromBody] PassLinkRequest request, CancellationToken token)
    {
        var registrationId = await ResolveRegistrationId(request.Token, token);

        if (registrationId is null) return UnsuccessfullResponse(LinkNotFound<PassDocumentDto>());

        var response = await _passDocumentService.GeneratePassPdf(registrationId.Value, token);

        if (response.Success is false) return UnsuccessfullResponse(LinkNotFound<PassDocumentDto>());

        var pass = response.Data!;

        return File(pass.Content, pass.ContentType, pass.FileName);
    }

    // Only a token that is correctly signed, unexpired and not revoked opens a pass.
    private async Task<Guid?> ResolveRegistrationId(string? passToken, CancellationToken token)
    {
        if (string.IsNullOrWhiteSpace(passToken)) return null;

        var validation = await _passTokenService.ValidatePassToken(passToken, token);

        return validation.Status is PassVerificationStatus.Valid && validation.RegistrationId != Guid.Empty
            ? validation.RegistrationId
            : null;
    }

    private static ResponseResult<T> LinkNotFound<T>() =>
        new(new NotFoundException("link", "Pass", "this link"));
}
