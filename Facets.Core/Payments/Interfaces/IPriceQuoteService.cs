using Facets.Core.Payments.DTOs;
using Facets.SharedKernal.Responses;

namespace Facets.Core.Payments.Interfaces;

public interface IPriceQuoteService
{
    /// <summary>
    /// Price an anonymous visitor would pay online for a pass category, for the event days still ahead.
    /// Uses the same calculation as the real invoice, so the figure shown equals the figure charged.
    /// </summary>
    /// <param name="selectedDays">The event days chosen by the visitor; when none are given all the days still ahead are used.</param>
    Task<ResponseResult<PriceQuoteDto>> GetPublicQuote(Guid eventId, Guid passCategoryId, IEnumerable<Guid>? selectedDays, CancellationToken token, IEnumerable<Guid>? pavilionSessionIds = null);
}
