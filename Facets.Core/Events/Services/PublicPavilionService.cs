using Facets.Core.Events.DTOs;
using Facets.Core.Events.Interfaces;
using Facets.Core.Events.Specs;
using Facets.SharedKernal.Exceptions;
using Facets.SharedKernal.Models;
using Facets.SharedKernal.Responses;

namespace Facets.Core.Events.Services;

internal sealed class PublicPavilionService : IPublicPavilionService
{
    private readonly IPavilionRepository _pavilionRepository;
    private readonly IEventService _eventService;

    public PublicPavilionService(IPavilionRepository pavilionRepository, IEventService eventService)
    {
        _pavilionRepository = pavilionRepository;
        _eventService = eventService;
    }

    public async Task<ResponseResult<IReadOnlyList<PublicPavilionOptionDto>>> GetOptions(Guid eventId, Guid passCategoryId, CancellationToken token, bool includeFull = false)
    {
        var eventResponse = await _eventService.GetEventById(eventId, token);

        if (eventResponse.Success is false) return new(eventResponse.Errors);

        var upcoming = EventDayDefaults.UpcomingDayIds(eventResponse.Data!.EventDates).ToHashSet();

        var (list, _) = await _pavilionRepository.GetProjectedListBySpec(new Paginator(), new PublicPavilionOptionsSpec(eventId, passCategoryId), token);

        // Only sessions on days still ahead and with a seat left; a pavilion with none left is not offered.
        IReadOnlyList<PublicPavilionOptionDto> options = list
            .Select(p => p with { Sessions = p.Sessions.Where(s => upcoming.Contains(s.EventDateId) && (includeFull || s.SeatsLeft > 0)).ToList() })
            .Where(p => p.Sessions.Count > 0)
            .ToList();

        return new(options, options.Count);
    }

    public async Task<ResponseResult<decimal>> PriceSelection(Guid eventId, Guid passCategoryId, IReadOnlyCollection<Guid> sessionIds, IReadOnlyCollection<Guid> chosenDays, CancellationToken token)
    {
        if (sessionIds.Count is 0) return new(0m);

        if (sessionIds.Distinct().Count() != sessionIds.Count)
            return new(new OperationFailedException("PavilionSessionIDs", "A pavilion session was chosen twice."));

        var optionsResponse = await GetOptions(eventId, passCategoryId, token);

        if (optionsResponse.Success is false) return new(optionsResponse.Errors);

        var eventResponse = await _eventService.GetEventById(eventId, token);

        if (eventResponse.Success is false) return new(eventResponse.Errors);

        var days = chosenDays.Count > 0 ? chosenDays.ToHashSet() : EventDayDefaults.UpcomingDayIds(eventResponse.Data!.EventDates).ToHashSet();

        decimal total = 0m;

        foreach (var id in sessionIds)
        {
            var match = optionsResponse.Data!.SelectMany(p => p.Sessions.Select(s => (Pavilion: p, Session: s))).FirstOrDefault(x => x.Session.Id == id);

            if (match.Session is null)
                return new(new OperationFailedException("PavilionSessionIDs", "A chosen pavilion session is no longer available. Please choose again."));

            if (days.Contains(match.Session.EventDateId) is false)
                return new(new OperationFailedException("PavilionSessionIDs", "A chosen pavilion session is on a day that is not part of your registration."));

            total += match.Pavilion.Rate;
        }

        return new(total);
    }
}
