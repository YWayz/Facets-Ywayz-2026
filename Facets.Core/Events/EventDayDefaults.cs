namespace Facets.Core.Events;

/// <summary>
/// The event days a visitor is registered for when the client does not pick any. Days that have already
/// passed cannot be registered for (the registration validator rejects them), so this is today and later;
/// if every day has passed all of them are returned so the validator reports "event has concluded".
/// Shared by online checkout, kiosk registration and the price quote so they always agree.
/// </summary>
public static class EventDayDefaults
{
    public static IReadOnlyList<Guid> UpcomingDayIds(IEnumerable<KeyValuePair<Guid, DateTimeOffset>> eventDates)
    {
        var all = eventDates.ToList();

        var today = DateTimeOffset.UtcNow.Date;

        var upcoming = all.Where(d => d.Value.Date >= today).Select(d => d.Key).ToList();

        return upcoming.Count > 0 ? upcoming : all.Select(d => d.Key).ToList();
    }

    /// <summary>
    /// Why a list of chosen days cannot be used (null when it can): each must be a day of this event, and not one that has already passed.
    /// Used by the online checkout and the kiosk so a screen that offers a day that is gone is told so in the same words.
    /// </summary>
    public static string? SelectionProblem(IReadOnlyCollection<Guid> supplied, IEnumerable<KeyValuePair<Guid, DateTimeOffset>> eventDates)
    {
        if (supplied.Count == 0) return null;

        var byId = eventDates.ToDictionary(d => d.Key, d => d.Value);

        if (supplied.Any(id => byId.ContainsKey(id) is false)) return "One of the selected days is not a day of this event";

        var today = DateTimeOffset.UtcNow.Date;

        if (supplied.Any(id => byId[id].Date < today)) return "A selected day has already passed";

        return null;
    }
}
