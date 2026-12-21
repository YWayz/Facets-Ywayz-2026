using static Facets.SharedKernal.AppEnums;

namespace Facets.Core.Security.Dtos;

public sealed record PassTokenValidationResult(PassVerificationStatus Status, Guid RegistrationId, Guid VisitorId, Guid EventId, IReadOnlyList<Guid> ScheduleIds, string? Jti)
{
    public static PassTokenValidationResult Fail(PassVerificationStatus status) =>
        new(status, Guid.Empty, Guid.Empty, Guid.Empty, Array.Empty<Guid>(), null);
}
