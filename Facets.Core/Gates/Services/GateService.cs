using Facets.Core.Gates.DTOs;
using Facets.Core.Gates.Entities;
using Facets.Core.Gates.Interfaces;
using Facets.Core.Participants.DTOs;
using Facets.Core.Participants.Interfaces;
using Facets.Core.Security.Interfaces;
using Facets.SharedKernal.Exceptions;
using Facets.SharedKernal.Interfaces;
using Facets.SharedKernal.Responses;
using static Facets.SharedKernal.AppEnums;

namespace Facets.Core.Gates.Services;

/// <summary>
/// Checkpoint C: gate entry/exit scanning. The gate reuses the signed-token verification (the same
/// <see cref="IPassTokenService.ValidatePassToken"/> path as verify-token) and the existing visitor
/// projection. Its two defining rules: it NEVER blocks a scan (a duplicate entry or an exit without a
/// recorded entry only produce a warning), and it ALWAYS logs a <see cref="GateEvent"/> — including
/// every failure outcome. It never throws; the endpoint always returns a structured 200 result.
/// </summary>
internal sealed class GateService : IGateService
{
    private const int DefaultRecentTake = 20;
    private const int MaxRecentTake = 100;

    private readonly IPassTokenService _passTokenService;
    private readonly IEventVisitorService _eventVisitorService;
    private readonly IGateEventRepository _gateEventRepository;
    private readonly ILoggedInUserService _loggedInUser;

    public GateService(IPassTokenService passTokenService,
                       IEventVisitorService eventVisitorService,
                       IGateEventRepository gateEventRepository,
                       ILoggedInUserService loggedInUser)
    {
        _passTokenService = passTokenService;
        _eventVisitorService = eventVisitorService;
        _gateEventRepository = gateEventRepository;
        _loggedInUser = loggedInUser;
    }

    public async Task<ResponseResult<GateScanResultDto>> Scan(GateScanDto model, CancellationToken token)
    {
        if (model is null || string.IsNullOrWhiteSpace(model.Token))
            return new(new BadRequestException(nameof(GateScanDto.Token), "Scan token is required"));

        if (string.IsNullOrWhiteSpace(model.GateName))
            return new(new BadRequestException(nameof(GateScanDto.GateName), "Gate name is required"));

        var now = DateTimeOffset.UtcNow;
        var scheduleDate = new DateTimeOffset(now.UtcDateTime.Date, TimeSpan.Zero);
        var operatorUserId = Guid.TryParse(_loggedInUser.UserId, out var parsed) ? parsed : Guid.Empty;
        var gateName = model.GateName.Trim();

        // 1. Validate the signed token exactly as verify-token does. On any non-Valid status we still
        //    log a GateEvent with the mapped failure result and return it (never throw, never block).
        var validation = await _passTokenService.ValidatePassToken(model.Token, token);

        if (validation.Status != PassVerificationStatus.Valid)
        {
            var failResult = MapStatus(validation.Status);

            var failEvent = await LogEvent(validation.RegistrationId, scheduleDate, model.Direction, gateName, operatorUserId, now, failResult, visitor: null, token);

            return new(BuildResult(failEvent, model.Direction, gateName, failResult, validation.Status, warning: null, visitor: null));
        }

        // 2. Valid token → resolve today's schedule + the shared visitor display/photo projection
        //    (no attendance mutation). A non-Valid status here (NotValidToday / NotFound) is still logged.
        var resolve = await _eventVisitorService.ResolveVerifiedVisitorForGate(validation.RegistrationId, validation.VisitorId, token);

        var resolvedStatus = resolve.Data!.Status;
        var visitor = resolve.Data.Visitor;

        if (resolvedStatus != PassVerificationStatus.Valid)
        {
            var failResult = MapStatus(resolvedStatus);

            var failEvent = await LogEvent(validation.RegistrationId, scheduleDate, model.Direction, gateName, operatorUserId, now, failResult, visitor, token);

            return new(BuildResult(failEvent, model.Direction, gateName, failResult, resolvedStatus, warning: null, visitor));
        }

        // 3. Warn-only rules — never block. "Currently inside" = more successful In than Out today.
        var (inCount, outCount) = await _gateEventRepository.GetTodaysPresenceCounts(_loggedInUser.FacetsEventId, validation.RegistrationId, scheduleDate, token);

        var result = GateScanResult.Valid;
        string? warning = null;

        if (model.Direction == GateDirection.In && (inCount - outCount) >= 1)
        {
            result = GateScanResult.DuplicateEntryWarning;
            warning = "Visitor has already entered and has not exited.";
        }
        else if (model.Direction == GateDirection.Out && inCount == 0)
        {
            result = GateScanResult.ExitWithoutEntryWarning;
            warning = "Visitor is exiting without a recorded entry today.";
        }

        var gateEvent = await LogEvent(validation.RegistrationId, scheduleDate, model.Direction, gateName, operatorUserId, now, result, visitor, token);

        return new(BuildResult(gateEvent, model.Direction, gateName, result, PassVerificationStatus.Valid, warning, visitor));
    }

    public async Task<ResponseResult<IReadOnlyList<GateRecentScanDto>>> GetRecentScans(string? gate, int take, CancellationToken token)
    {
        var bounded = take <= 0 ? DefaultRecentTake : Math.Min(take, MaxRecentTake);

        var list = await _gateEventRepository.GetRecentScans(_loggedInUser.FacetsEventId, NormaliseGate(gate), bounded, token);

        return new(list, list.Count);
    }

    public async Task<ResponseResult<GateCountsDto>> GetCounts(string? gate, CancellationToken token)
    {
        var scheduleDate = new DateTimeOffset(DateTimeOffset.UtcNow.UtcDateTime.Date, TimeSpan.Zero);

        var (inCount, outCount) = await _gateEventRepository.GetTodaysCounts(_loggedInUser.FacetsEventId, NormaliseGate(gate), scheduleDate, token);

        return new(new GateCountsDto(inCount, outCount, Math.Max(0, inCount - outCount)));
    }

    private async Task<GateEvent> LogEvent(Guid registrationId,
                                           DateTimeOffset scheduleDate,
                                           GateDirection direction,
                                           string gateName,
                                           Guid operatorUserId,
                                           DateTimeOffset timestamp,
                                           GateScanResult result,
                                           QRVerifiedVisitorDto? visitor,
                                           CancellationToken token)
    {
        // The gate is always scoped to the operator's current event, so failed/unresolved scans still
        // attribute to it and surface on the gate screen.
        var gateEvent = new GateEvent(registrationId,
                                      _loggedInUser.FacetsEventId,
                                      scheduleDate,
                                      direction,
                                      gateName,
                                      operatorUserId,
                                      timestamp,
                                      result,
                                      BuildVisitorName(visitor),
                                      visitor?.PassCategory);

        _gateEventRepository.Add(gateEvent);

        await _gateEventRepository.SaveChangesAsync(token);

        return gateEvent;
    }

    private static GateScanResultDto BuildResult(GateEvent gateEvent,
                                                 GateDirection direction,
                                                 string gateName,
                                                 GateScanResult result,
                                                 PassVerificationStatus status,
                                                 string? warning,
                                                 QRVerifiedVisitorDto? visitor) =>
        new(gateEvent.Id,
            gateEvent.Timestamp,
            direction,
            gateName,
            result,
            status,
            IsSuccessful(result),
            warning,
            BuildVisitorName(visitor),
            visitor?.PassCategory,
            visitor?.profileImageURL);

    private static string? BuildVisitorName(QRVerifiedVisitorDto? visitor) =>
        visitor is null ? null : $"{visitor.FirstName} {visitor.LastName}".Trim();

    private static string? NormaliseGate(string? gate) =>
        string.IsNullOrWhiteSpace(gate) ? null : gate.Trim();

    // A warning is still a successful, logged scan; only the hard statuses are failures.
    private static bool IsSuccessful(GateScanResult result) =>
        result is GateScanResult.Valid or GateScanResult.DuplicateEntryWarning or GateScanResult.ExitWithoutEntryWarning;

    private static GateScanResult MapStatus(PassVerificationStatus status) => status switch
    {
        PassVerificationStatus.Expired => GateScanResult.Expired,
        PassVerificationStatus.Tampered => GateScanResult.Tampered,
        PassVerificationStatus.Revoked => GateScanResult.Revoked,
        PassVerificationStatus.NotValidToday => GateScanResult.NotValidToday,
        _ => GateScanResult.NotFound
    };
}
