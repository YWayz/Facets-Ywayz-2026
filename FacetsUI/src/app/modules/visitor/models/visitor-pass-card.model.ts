/** What the printed counter pass shows (GET visitor-passes/card/...). The signed QR comes from the pass-token endpoint. */
export class VisitorPassCardModel {
    eventName: string;
    fullName: string;
    companyName: string | null;
    countryName: string;
    identityLabel: string;
    identityNumber: string;
    passCategoryName: string;
    passCategoryColor: string;
    passDate: string;
    validDays: string[];
    visitorReference: string;
    generatedOn: string;
    photoDataUrl: string | null;
}
