using Ardalis.Specification;
using Facets.Core.Common.Interfaces;
using Facets.Core.Kiosks.Entities;
using Facets.SharedKernal.Models;

namespace Facets.Core.Kiosks.Interfaces;

public interface IKioskDeviceRepository : IBaseRepository
{
    KioskDevice Add(KioskDevice entity);

    Task<KioskDevice?> GetById(Guid id, CancellationToken token, bool asTracking = false);

    /// <summary>Tracking load by provisioning-code hash (regardless of state; the service validates it).</summary>
    Task<KioskDevice?> GetByProvisioningCodeHash(string provisioningCodeHash, CancellationToken token);

    /// <summary>
    /// No-tracking load (with its counter) of an Active, provisioned device by its device-token hash.
    /// Used by the kiosk authentication handler.
    /// </summary>
    Task<KioskDevice?> GetActiveByTokenHash(string tokenHash, CancellationToken token);

    Task<(IReadOnlyList<TResult> list, int totalRecords)> GetProjectedListBySpec<TResult>(Paginator paginator, ISpecification<KioskDevice, TResult> specification, CancellationToken token);

    /// <summary>Updates only LastSeenAt (no audit/domain-event side effects) for a heartbeat on each call.</summary>
    Task TouchLastSeen(Guid id, DateTimeOffset at, CancellationToken token);
}
