using Facets.Core.Events.DTOs;
using Facets.SharedKernal.Responses;

namespace Facets.Core.Events.Interfaces;

/// <summary>Pavilion sessions offered on the public registration form (the old online form had a pavilion step when the event had pavilions).</summary>
public interface IPublicPavilionService
{
    /// <summary>The pavilions (with upcoming sessions that still have seats; <paramref name="includeFull"/> also lists full ones, to describe a booking) open to this pass type. Empty when the event has none.</summary>
    Task<ResponseResult<IReadOnlyList<PublicPavilionOptionDto>>> GetOptions(Guid eventId, Guid passCategoryId, CancellationToken token, bool includeFull = false);

    /// <summary>
    /// Checks a visitor's chosen sessions (each is on offer to this pass type, still has a seat, falls on one of the chosen days, none twice) and returns
    /// what they cost. <paramref name="chosenDays"/> empty means all the days still ahead.
    /// </summary>
    Task<ResponseResult<decimal>> PriceSelection(Guid eventId, Guid passCategoryId, IReadOnlyCollection<Guid> sessionIds, IReadOnlyCollection<Guid> chosenDays, CancellationToken token);
}
