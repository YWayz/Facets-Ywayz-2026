export class PassCategoryRatesModel {
    id: string;
    passCategoryId: string;
    passCategoryName: string;
    isChargeable: boolean;
    rate: number;
    discountedRate: number;
    applyEarlyRegistrationDiscountedRate: boolean;
    applyOnlineRegistrationDiscountedRate: boolean;
    applyEntireEventDiscountedRate: boolean;
    earlyRegistrationDiscountedRateValidUntil: Date | string;
    visitorRegistrationStartsOn: Date;
    visitorRegistrationEndsOn: Date;
    rateType: string;
    /** Most a visitor pays in total for 2 or more days (null = no limit; per-day rates only). */
    multiDayMaximumTotal: number | string | null;
}