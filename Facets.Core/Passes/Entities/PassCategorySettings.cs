using Facets.SharedKernal.Interfaces;
using Facets.SharedKernal.Models;
using Facets.SharedKernal.Responses;
using static Facets.SharedKernal.AppEnums;

namespace Facets.Core.Passes.Entities;

public sealed class PassCategorySettings : EntityBase, ICreatedAudit, IUpdatedAudit
{
    public DateTimeOffset CreatedOn { get; set; }
    public string? CreatedBy { get; set; }
    public DateTimeOffset? UpdatedOn { get; set; }
    public string? UpdatedBy { get; set; }


    public Guid PassCategoryId { get; private set; }
    public PassCategory? PassCategory { get; private set; }

    public bool IsChargeable { get; private set; }

    public decimal Rate { get; private set; }

    public decimal DiscountedRate { get; private set; }

    public bool ApplyEarlyRegistrationDiscountedRate { get; private set; }
    public bool ApplyOnlineRegistrationDiscountedRate { get; private set; }
    public bool ApplyEntireEventDiscountedRate { get; private set; }
    public RateType RateType { get; private set; }

    /// <summary>When set, a visitor attending 2 or more days never pays more than this in total (e.g. 1 day 3,000 / 2 or more days 5,000).</summary>
    public decimal? MultiDayMaximumTotal { get; private set; }

    public DateTimeOffset? EarlyRegistrationDiscountedRateValidUntil { get; private set; }

    private PassCategorySettings() { }

    public PassCategorySettings(bool isChargeable,
                                decimal rate,
                                decimal discountedRate,
                                bool applyEarlyRegistrationDiscountedRate,
                                bool applyOnlineRegistrationDiscountedRate,
                                bool applyEntireEventDiscountedRate,
                                DateTimeOffset? earlyRegistrationDiscountedRateValidUntil,
                                decimal? multiDayMaximumTotal = null)
    {
        MultiDayMaximumTotal = multiDayMaximumTotal;
        IsChargeable = isChargeable;
        Rate = rate;
        DiscountedRate = discountedRate;
        ApplyEarlyRegistrationDiscountedRate = applyEarlyRegistrationDiscountedRate;
        ApplyOnlineRegistrationDiscountedRate = applyOnlineRegistrationDiscountedRate;
        ApplyEntireEventDiscountedRate = applyEntireEventDiscountedRate;
        RateType = RateType.PerDayRate;

        if (ApplyEarlyRegistrationDiscountedRate is true) EarlyRegistrationDiscountedRateValidUntil = earlyRegistrationDiscountedRateValidUntil;
        else EarlyRegistrationDiscountedRateValidUntil = null;

        if (ApplyEarlyRegistrationDiscountedRate ||
            ApplyOnlineRegistrationDiscountedRate ||
            ApplyEntireEventDiscountedRate)
        {
            DiscountedRate = discountedRate;
        }
        else DiscountedRate = 0M;
    }

    internal ResponseResult UpdatePassCategoryRateInfo(bool isChargeable,
                                                       decimal rate,
                                                       decimal discountedRate,
                                                       bool applyEarlyRegistrationDiscountedRate,
                                                       bool applyOnlineRegistrationDiscountedRate,
                                                       bool applyEntireEventDiscountedRate,
                                                       DateTimeOffset? earlyRegistrationDiscountedRateValidUntil,
                                                       RateType rateType,
                                                       decimal? multiDayMaximumTotal = null)
    {
        MultiDayMaximumTotal = rateType is RateType.FlatRate ? null : multiDayMaximumTotal;
        IsChargeable = isChargeable;
        Rate = rate;
        DiscountedRate = discountedRate;
        ApplyEarlyRegistrationDiscountedRate = applyEarlyRegistrationDiscountedRate;
        ApplyOnlineRegistrationDiscountedRate = applyOnlineRegistrationDiscountedRate;
        ApplyEntireEventDiscountedRate = applyEntireEventDiscountedRate;
        RateType = rateType;

        if (ApplyEarlyRegistrationDiscountedRate is true) EarlyRegistrationDiscountedRateValidUntil = earlyRegistrationDiscountedRateValidUntil;
        else EarlyRegistrationDiscountedRateValidUntil = null;

        if (ApplyEarlyRegistrationDiscountedRate ||
            ApplyOnlineRegistrationDiscountedRate ||
            ApplyEntireEventDiscountedRate)
        {
            DiscountedRate = discountedRate;
        }
        else DiscountedRate = 0M;

        if (RateType is RateType.FlatRate)
        {
            ApplyEntireEventDiscountedRate = false;
        }

        return new ResponseResult();
    }

    internal ResponseResult UpdateIsChargeableStatus(bool isChargeable)
    {
        IsChargeable = isChargeable;

        return new ResponseResult();
    }
}
