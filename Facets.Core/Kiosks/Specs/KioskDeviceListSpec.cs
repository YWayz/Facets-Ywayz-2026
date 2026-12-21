using Ardalis.Specification;
using Facets.Core.Kiosks.DTOs;
using Facets.Core.Kiosks.Entities;

namespace Facets.Core.Kiosks.Specs;

/// <summary>Projected list of an event's kiosk devices (newest first). Never exposes any secret/hash.</summary>
public sealed class KioskDeviceListSpec : Specification<KioskDevice, KioskDeviceDto>
{
    public KioskDeviceListSpec(Guid eventId)
    {
        Query.Where(w => w.RegistrationCounter.EventId == eventId);

        Query.OrderByDescending(o => o.CreatedOn);

        Query.Select(e => new KioskDeviceDto(e.Id,
                                             e.Name,
                                             e.RegistrationCounterId,
                                             e.RegistrationCounter.Name,
                                             e.Status,
                                             e.Provisioned,
                                             e.LastSeenAt,
                                             e.CreatedOn));
    }
}
