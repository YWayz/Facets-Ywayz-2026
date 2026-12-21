namespace Facets.Core.Security.Dtos;

public sealed record PassTokenPayload(Guid RegistrationId, Guid VisitorId, Guid EventId, IEnumerable<Guid> ScheduleIds, string Category, DateTimeOffset ExpiresAt);
