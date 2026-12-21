using static Facets.SharedKernal.AppEnums;

namespace Facets.Core.Gates.DTOs;

/// <summary>Request body for <c>POST api/gate/scan</c>.</summary>
public sealed record GateScanDto(string Token, GateDirection Direction, string GateName);

/// <summary>
/// Structured result of a gate scan. The API always returns 200 with this payload (the gate never
/// blocks); the caller decides how to present <see cref="Result"/>. A warning (<see cref="Warning"/>
/// non-null) is still a successful scan (<see cref="IsSuccessfulScan"/> true).
/// </summary>
public sealed record GateScanResultDto(Guid GateEventId,
                                       DateTimeOffset ScannedAt,
                                       GateDirection Direction,
                                       string GateName,
                                       GateScanResult Result,
                                       PassVerificationStatus Status,
                                       bool IsSuccessfulScan,
                                       string? Warning,
                                       string? VisitorName,
                                       string? PassCategory,
                                       string? ProfileImageURL);

/// <summary>A row in the gate screen's recent-scans list.</summary>
public sealed record GateRecentScanDto(Guid GateEventId,
                                       DateTimeOffset ScannedAt,
                                       GateDirection Direction,
                                       string GateName,
                                       GateScanResult Result,
                                       string? VisitorName,
                                       string? PassCategory);

/// <summary>Today's in/out counters for the gate screen.</summary>
public sealed record GateCountsDto(int InCount, int OutCount, int CurrentlyInside);
