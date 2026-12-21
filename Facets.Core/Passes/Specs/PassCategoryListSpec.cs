using Ardalis.Specification;
using Facets.Core.Passes.DTOs;
using Facets.Core.Passes.Entities;
using Facets.Core.Passes.Filters;
using Facets.SharedKernal;

namespace Facets.Core.Passes.Specs;

public sealed class PassCategoryListSpec : Specification<PassCategory, PassCategoryDto>
{
    public PassCategoryListSpec(Guid eventId, PassCategoryFilter filter, bool publicOnly = false)
    {
        Query.Where(w => w.EventId == eventId).OrderByDescending(s => s.CreatedOn);

        // Public site: never list staff (team member) categories. Keep in step with PublicPassCategoryRules.
        if (publicOnly)
        {
            Query.Where(w => w.PassCategoryType == AppEnums.PassCategoryType.LocalAndForeignVisitor
                          || w.PassCategoryType == AppEnums.PassCategoryType.LocalBuyer
                          || w.PassCategoryType == AppEnums.PassCategoryType.ForeignBuyer
                          || w.PassCategoryType == AppEnums.PassCategoryType.Custom_Visitor);
        }

        Query.Select(e => new PassCategoryDto
        (
         e.Id,
         e.EventId,
         e.Name,
         e.Description,
         e.VisitorPassCategoryType,
         e.Color,
         e.IsDefault,
         e.PassType!.Name,
         e.PassCategorySettings.Select(s => new PassCategorySettingsDto(
                                                s.Id,
                                                s.PassCategoryId,
                                                s.IsChargeable,
                                                s.Rate,
                                                s.DiscountedRate,
                                                s.ApplyEarlyRegistrationDiscountedRate,
                                                s.ApplyOnlineRegistrationDiscountedRate,
                                                s.ApplyEntireEventDiscountedRate,
                                                s.EarlyRegistrationDiscountedRateValidUntil,
                                                s.RateType,
                                                s.MultiDayMaximumTotal))
                                                .ToList(),
         e.PassCategoryPavilionSettings.Select(s => new PassCategoryPavilionSettingsDto(s.Id, 
                                                                                        s.PavilionRate, 
                                                                                        s.PassCategoryId, 
                                                                                        s.PavilionId, 
                                                                                        s.PassCategory.Name, 
                                                                                        s.PassCategory.PassType!.Name))
                                                                                        .ToList()
         )
        {
            ForeignOnly = e.PassCategoryType == AppEnums.PassCategoryType.ForeignBuyer
        });
    }
}
