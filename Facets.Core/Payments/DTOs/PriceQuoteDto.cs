namespace Facets.Core.Payments.DTOs;

/// <summary>
/// What a visitor would be charged to register now: the real invoice total for the days they would be
/// registered for (remaining event days), after any discounts - the same number the checkout invoice gets.
/// </summary>
public sealed record PriceQuoteDto(decimal Amount, string Currency, int Days, bool IsComplimentary,
                           IReadOnlyList<QuoteDayDto>? AvailableDays = null, decimal PavilionAmount = 0);

/// <summary>An event day the visitor can still register for, and whether it is part of this quote.</summary>
public sealed record QuoteDayDto(Guid Id, DateTimeOffset Date, bool Selected);
