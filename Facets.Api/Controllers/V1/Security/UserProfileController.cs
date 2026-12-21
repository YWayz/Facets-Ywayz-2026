using Facets.Core.Common.Dtos;
using Facets.Core.Security.Dtos;
using Facets.Core.Security.Interfaces;
using Facets.SharedKernal.Responses;
using Facets.Core.Security.AuthPolicies;
using Facets.SharedKernal.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Facets.Api.Controllers.V1.Security;

[Route("api/security/users/{userId}/profile")]
[ApiController]
public sealed class UserProfileController : AdminAppControllerBase
{
    private readonly ISecurityService _securityService;
    private readonly ILoggedInUserService _loggedInUser;
    private readonly IAuthorizationService _authorization;

    public UserProfileController(ISecurityService securityService, ILoggedInUserService loggedInUser, IAuthorizationService authorization)
    {
        _securityService = securityService;
        _loggedInUser = loggedInUser;
        _authorization = authorization;
    }

    // A profile belongs to one user. Anyone may use their own. Another user's profile needs the matching user
    // permission (Edit to change it, View or Edit to read it). Anything else looks like "not found".
    private async Task<bool> MayUse(Guid userId, bool changes)
    {
        if (string.Equals(userId.ToString(), _loggedInUser.UserId, StringComparison.OrdinalIgnoreCase)) return true;

        if ((await _authorization.AuthorizeAsync(User, ApplicationAuthPolicy.UserPolicy.Edit)).Succeeded) return true;

        return changes is false && (await _authorization.AuthorizeAsync(User, ApplicationAuthPolicy.UserPolicy.View)).Succeeded;
    }

    private ActionResult NotYours() => NotFound();

    [HttpPut("change-password")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(typeof(ErrorResponse), StatusCodes.Status404NotFound)]
    public async Task<ActionResult> ChangeUserPassword([FromRoute] Guid userId, [FromBody] UpdateUserPasswordDto model)
    {
        if (await MayUse(userId, changes: true) is false) return NotYours();

        var response = await _securityService.ChangeUserPassword(userId, model, CancellationToken.None);

        return response.Success ? NoContent() : UnsuccessfullResponse(response);
    }

    [HttpGet]
    [ProducesResponseType(typeof(ResponseResult<UserProfileDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ErrorResponse), StatusCodes.Status404NotFound)]
    public async Task<ActionResult> GetUserProfileById([FromRoute] Guid userId, CancellationToken token)
    {
        if (await MayUse(userId, changes: false) is false) return NotYours();

        var response = await _securityService.GetUserProfile(userId, token);

        return response.Success ? Ok(response) : UnsuccessfullResponse(response);
    }

    [HttpPut]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(typeof(ErrorResponse), StatusCodes.Status404NotFound)]
    public async Task<ActionResult> UpdateUserProfile([FromRoute] Guid userId, [FromBody] UpdateUserProfileDto model)
    {
        if (await MayUse(userId, changes: true) is false) return NotYours();

        var response = await _securityService.UpdateUserProfile(userId, model, CancellationToken.None);

        return response.Success ? NoContent() : UnsuccessfullResponse(response);
    }

    [HttpPost("image")]
    [ProducesResponseType(typeof(ResponseResult<FileDto>), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ErrorResponse), StatusCodes.Status404NotFound)]
    public async Task<ActionResult> AddProfileImage([FromRoute] Guid userId, IFormFile file)
    {
        if (await MayUse(userId, changes: true) is false) return NotYours();

        var response = await _securityService.AddProfileImageToExistingUser(userId, file, CancellationToken.None);

        return response.Success ? Created(response.Data!.URI, response) : UnsuccessfullResponse(response);
    }

    [HttpDelete("image")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(typeof(ErrorResponse), StatusCodes.Status404NotFound)]
    public async Task<ActionResult> RemoveProfileImage([FromRoute] Guid userId)
    {
        if (await MayUse(userId, changes: true) is false) return NotYours();

        var response = await _securityService.RemoveUserProfileImage(userId, CancellationToken.None);

        return response.Success ? NoContent() : UnsuccessfullResponse(response);
    }
}


