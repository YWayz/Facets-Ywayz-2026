namespace Facets.Core.Events.DTOs;

/// <summary>A pavilion session a visitor can still add to an online registration, with the seats left.</summary>
public sealed record PublicPavilionSessionDto(Guid Id, Guid EventDateId, DateTimeOffset EventDate, DateTimeOffset StartTime, DateTimeOffset EndTime, int SeatsLeft);

/// <summary>A pavilion open to a pass type: its name, the rate that pass type pays per session, and the sessions on offer.</summary>
public sealed record PublicPavilionOptionDto(Guid PavilionId, string Name, decimal Rate, IReadOnlyList<PublicPavilionSessionDto> Sessions);
