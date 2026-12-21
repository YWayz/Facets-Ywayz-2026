using static Facets.SharedKernal.AppEnums;

namespace Facets.Core.Participants.DTOs;

public sealed record PassVerificationResultDto(PassVerificationStatus Status, QRVerifiedVisitorDto? Visitor);
