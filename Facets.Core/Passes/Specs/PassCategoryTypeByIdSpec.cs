using Ardalis.Specification;
using Facets.Core.Passes.Entities;
using static Facets.SharedKernal.AppEnums;

namespace Facets.Core.Passes.Specs;

/// <summary>The type of one pass category in an event (None when it does not exist), for eligibility checks.</summary>
internal sealed class PassCategoryTypeByIdSpec : Specification<PassCategory, PassCategoryType>
{
    public PassCategoryTypeByIdSpec(Guid eventId, Guid passCategoryId)
    {
        Query.Where(w => w.Id == passCategoryId && w.EventId == eventId);

        Query.Select(e => e.PassCategoryType);
    }
}
