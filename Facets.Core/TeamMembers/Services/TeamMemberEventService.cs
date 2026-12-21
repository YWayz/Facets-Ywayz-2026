using Facets.Core.Common.Interfaces;
using Facets.Core.Passes.DTOs;
using Facets.Core.Passes.Filters;
using Facets.Core.Passes.Interfaces;
using Facets.Core.TeamMembers.DTOs;
using Facets.Core.TeamMembers.Entities;
using Facets.Core.TeamMembers.Filters;
using Facets.Core.TeamMembers.Interfaces;
using Facets.Core.TeamMembers.Specs;
using Facets.SharedKernal;
using Facets.SharedKernal.Exceptions;
using Facets.SharedKernal.Extensions;
using Facets.SharedKernal.Helpers;
using Facets.SharedKernal.Interfaces;
using Facets.SharedKernal.Models;
using Facets.SharedKernal.Responses;
using System.Text;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Nodes;
using static Facets.SharedKernal.AppEnums;

namespace Facets.Core.TeamMembers.Services;

public sealed class TeamMemberEventService : ITeamMemberEventService
{
    private readonly ITeamMemberEventRepository _teamMemberEventRepository;
    private readonly IPassTemplateService _passTemplateService;
    private readonly IFileRespository _fileRespository;
    private readonly IApplicationContext _applicationContext;
    private readonly ITeamMemberActivityService _teamMemberActivityService;
    private readonly ILoggedInUserService _loggedInUser;

    public TeamMemberEventService(ITeamMemberEventRepository teamMemberEventRepository, ILoggedInUserService loggedInUser, IPassTemplateService passTemplateService, IFileRespository fileRespository, IApplicationContext applicationContext, ITeamMemberActivityService teamMemberActivityService)
    {
        _teamMemberEventRepository = teamMemberEventRepository;
        _passTemplateService = passTemplateService;
        _fileRespository = fileRespository;
        _applicationContext = applicationContext;
        _teamMemberActivityService = teamMemberActivityService;
        _loggedInUser = loggedInUser;
    }

    public async Task<ResponseResult<IReadOnlyList<TeamMemberEventDto>>> GetTeamMembersByEvent(Paginator paginator, TeamMemberEventFilter filter, CancellationToken token)
    {
        var (list, totalRecords) = await _teamMemberEventRepository.GetProjectedListBySpec(paginator, new TeamMembersByEventSpec(filter), token);

        return new(list, totalRecords);

    }

    public async Task<ResponseResult> RemoveTeamMemberFromEvent(Guid eventId, Guid teamMemberId, CancellationToken cancellationToken)
    {
        var teamMemberEvent = await _teamMemberEventRepository.GetTeamMemberEventBySpec(new TeamMemberEventByIdAndEventIdSpec(teamMemberId, eventId), cancellationToken, asTracking: true);

        if (teamMemberEvent is null) return new(new NotFoundException(nameof(teamMemberId), "Team Member", teamMemberId));

        teamMemberEvent.CancelTeamMemberFromEvent();

        await _teamMemberEventRepository.SaveChangesAsync(cancellationToken);
        return new();
    }

    public async Task<ResponseResult<TeamMemberPassTemplateDto>> GetTeamMemberPassGenerationTemplate(Guid teamMemberId, CancellationToken token)
    {
        var template = await _passTemplateService.GetPassTemplates(new Paginator(), _loggedInUser.FacetsEventId, new PassTemplateFilter(PassType.TeamMember), token);

        if (template.TotalRecordCount is 0) return new ResponseResult<TeamMemberPassTemplateDto>(new OperationFailedException("Team Member Pass Template", "No Pass template available for current event"));

        var teamMemberPass = await _teamMemberEventRepository.GetPassTemplateTeamMemberBySpec(new PassTemplateTeamMemberByTeamMemberIdSpec(teamMemberId, _loggedInUser.FacetsEventId), token);

        if (teamMemberPass is null)
            return new ResponseResult<TeamMemberPassTemplateDto>(new OperationFailedException("Team Member", "This team member is not registered for the current event"));

        // A photo that cannot be opened (not stored, or kept on another storage account) must not stop the pass: it is drawn with the
        // template's placeholder picture and the photo can be fixed afterwards.
        var imageResponse = await _fileRespository.DownloadAsStream(AppConstants.BlobStorage.ContainerName.TeamMemberProfileImage, teamMemberPass.ProfileImage, token);

        var templateData = template.Data!.First();

        // The values go into JSON text, so they are escaped (a name or company with a quote in it must not break the pass).
        StringBuilder templateBuilder = new(templateData.TemplateText);

        string templateText = templateBuilder
                              .Replace("Event Name", JsonValue(teamMemberPass.EventName.ToUpper()))
                              .Replace("First Name", JsonValue(teamMemberPass.FirstName.ToUpper()))
                              .Replace("Last Name", JsonValue(teamMemberPass.LastName.ToUpper()))
                              .Replace("NIC Number/ Passport Number", JsonValue((teamMemberPass.VisitorIdentityType == VisitorIdentityType.NIC ?
                                                                                 teamMemberPass.NICNumber : teamMemberPass.PassportNumber)?.ToUpper()))
                              .Replace("Mobile Number", JsonValue(teamMemberPass.MobileNumber))
                              .Replace("Pass Date", JsonValue(FormatPassDates(teamMemberPass.PassDate, teamMemberPass.PassEndDate)))
                              .Replace("Pass Generated Date & Time", JsonValue(teamMemberPass.PassGeneratedDateTime.ToString().ToUpper()))
                              .Replace("Company", JsonValue(teamMemberPass.CompanyName?.ToUpper()))
                              .ToString();

        // The team member's own photo goes in place of the template's placeholder picture, wherever the template was designed
        // (the address in the saved template is the address of the site it was designed on, so it is matched by the picture's name).
        if (imageResponse.Success) templateText = PutPhotoOnPass(templateText, imageResponse.Data!);

        var fullName = teamMemberPass.FirstName.ToUpper() + " " + teamMemberPass.LastName.ToUpper();

        await AddTeamMemberPassGenerationActivity(_loggedInUser.FacetsEventId, teamMemberId, teamMemberPass);

        return new ResponseResult<TeamMemberPassTemplateDto>(new TeamMemberPassTemplateDto(templateData.Width, templateData.Height, templateText, teamMemberPass.PassCategoryColor, teamMemberPass.PassCategoryName.ToUpper(), teamMemberPass.ProfileImage, fullName));

        async Task AddTeamMemberPassGenerationActivity(Guid eventId, Guid teamMemberId, PassTemplateTeamMemberDto teamMemberPass)
        {
            string description = $"{teamMemberPass.PassGeneratedDateTime} - Generated pass";

            TeamMemberActivity activity = new(eventId, teamMemberId, description, TeamMemberActivityType.PassGenerated);

            _teamMemberActivityService.AddTeamMemberActivity(activity);

            await _teamMemberEventRepository.SaveChangesAsync(token);
        }
    }

    public async Task<ResponseResult<QRVerifiedTeamMemberDto>> VerifyPass(TeamMemberPassVerificationDto model, CancellationToken token)
    {
        var teamMeberEvent = await _teamMemberEventRepository.GetPassToVerify(model.EventId, model.TeamMemberId, token);

        if (teamMeberEvent is null)
            return new(new OperationFailedException("Team Member Event", "Team member is not assigned to this event"));

        return new(teamMeberEvent);
    }

    // A team member works the whole event, so the pass shows the first to the last day ("04 - 06 Jan 2027"), not one arbitrary day.
    private static string FormatPassDates(DateTimeOffset first, DateTimeOffset last)
    {
        var from = first.GetLocalTime(AppConstants.SriLankaTimeZone);
        var to = last.GetLocalTime(AppConstants.SriLankaTimeZone);

        if (from.Date == to.Date) return from.ToApplicationDateFormat();

        return from.Year == to.Year && from.Month == to.Month
            ? $"{from:dd} - {to:dd MMM yyyy}"
            : $"{from:dd MMM yyyy} - {to:dd MMM yyyy}";
    }

    private static string JsonValue(string? value) => JsonEncodedText.Encode(value ?? string.Empty).ToString();

    /// <summary>
    /// Puts the photo in the template's placeholder picture(s) (an image whose file is user-profile.png). The photo is cut to the shape of the
    /// picture box (not stretched) at twice the size it is shown, so it prints sharp.
    /// </summary>
    public static string PutPhotoOnPass(string templateText, Stream photo)
    {
        JsonNode? root;

        try { root = JsonNode.Parse(templateText); }
        catch (JsonException) { return templateText; }

        if (root?["objects"] is not JsonArray objects) return templateText;

        using var buffer = new MemoryStream();
        photo.CopyTo(buffer);
        byte[] bytes = buffer.ToArray();

        foreach (var node in objects)
        {
            if (node is not JsonObject image || (string?)image["type"] != "image") continue;

            string? src = (string?)image["src"];

            if (src is null || src.EndsWith("assets/images/user-profile.png", StringComparison.OrdinalIgnoreCase) is false) continue;

            double scaleX = (double?)image["scaleX"] ?? 1, scaleY = (double?)image["scaleY"] ?? 1;
            double shownWidth = ((double?)image["width"] ?? 150) * scaleX, shownHeight = ((double?)image["height"] ?? 200) * scaleY;

            int pixelsWide = (int)Math.Clamp(Math.Round(shownWidth * 2), 60, 1200), pixelsHigh = (int)Math.Clamp(Math.Round(shownHeight * 2), 60, 1600);

            try
            {
                image["src"] = ImageHelper.GetPassPhotoAsDataUrl(new MemoryStream(bytes), pixelsWide, pixelsHigh);
            }
            catch (Exception)
            {
                continue; // a file that is not a readable picture: the placeholder stays
            }

            image["width"] = pixelsWide;
            image["height"] = pixelsHigh;
            image["scaleX"] = shownWidth / pixelsWide;
            image["scaleY"] = shownHeight / pixelsHigh;
        }

        return root.ToJsonString();
    }
}
