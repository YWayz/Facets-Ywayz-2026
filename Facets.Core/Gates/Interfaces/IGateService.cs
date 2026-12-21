using Facets.Core.Gates.DTOs;
using Facets.SharedKernal.Responses;

namespace Facets.Core.Gates.Interfaces;

public interface IGateService
{
    /// <summary>
    /// C: validates the signed pass token (same path as verify-token), resolves the visitor projection,
    /// applies the warn-only entry/exit rules and ALWAYS logs a GateEvent (including failures). Never
    /// throws and never blocks — always returns a structured result.
    /// </summary>
    Task<ResponseResult<GateScanResultDto>> Scan(GateScanDto model, CancellationToken token);

    /// <summary>Recent scans feeding the gate screen's list (current event, optionally one gate).</summary>
    Task<ResponseResult<IReadOnlyList<GateRecentScanDto>>> GetRecentScans(string? gate, int take, CancellationToken token);

    /// <summary>Today's in/out counters for the current event (optionally one gate).</summary>
    Task<ResponseResult<GateCountsDto>> GetCounts(string? gate, CancellationToken token);
}
