using Ardalis.Specification;
using Facets.Core.Counters.Entities;
using Facets.Core.Events.Entities;
using static Facets.SharedKernal.AppEnums;

namespace Facets.Core.Kiosks.Specs;

/// <summary>Open mode, Development fallback: the newest Active event.</summary>
internal sealed class KioskDefaultEventSpec : Specification<Event, Guid>
{
    public KioskDefaultEventSpec()
    {
        Query.Where(e => e.Status == EventStatus.Active)
             .OrderByDescending(e => e.VisitorRegistrationStartsOn);

        Query.Select(e => e.Id);
    }
}

/// <summary>Open mode: the counter to attribute kiosk revenue to - an explicit one, else the event's first usable one.</summary>
internal sealed class KioskCounterSpec : Specification<VisitorRegistrationCounter, Guid>
{
    public KioskCounterSpec(Guid eventId, Guid? counterId)
    {
        Query.Where(c => c.EventId == eventId);

        if (counterId.HasValue)
        {
            Query.Where(c => c.Id == counterId.Value);
        }
        else
        {
            Query.Where(c => c.CounterType == CounterType.RegistrationAndPayment || c.CounterType == CounterType.PaymentOnly)
                 .OrderBy(c => c.CreatedOn);
        }

        Query.Select(c => c.Id);
    }
}
