using static Facets.SharedKernal.AppEnums;

namespace Facets.Core.Passes;

/// <summary>
/// Which pass categories an unauthenticated visitor may register for on the public site / kiosk.
/// Staff categories (<see cref="PassCategoryType.TeamMember"/>: organiser, security, exhibitor, sponsor ...) are
/// complimentary and are issued by staff only - they must never be reachable from a public form, whatever
/// the client sends. This is the same set the original public registration flow offered.
/// </summary>
public static class PublicPassCategoryRules
{
    public static bool IsOpenToPublic(PassCategoryType type) =>
        type is PassCategoryType.LocalAndForeignVisitor
             or PassCategoryType.LocalBuyer
             or PassCategoryType.ForeignBuyer
             or PassCategoryType.Custom_Visitor;

    /// <summary>The Foreign - Buyer pass is free and is for visitors from outside Sri Lanka: a Sri Lankan resident takes the Visitor pass.</summary>
    public static bool IsForeignOnly(PassCategoryType type) => type is PassCategoryType.ForeignBuyer;

    /// <summary>Why this country cannot take this pass (null when it can). <paramref name="countryIso"/> is the ISO code of the chosen country.</summary>
    public static string? CountryProblem(PassCategoryType type, string? countryIso) =>
        IsForeignOnly(type) && string.Equals(countryIso, "LK", StringComparison.OrdinalIgnoreCase)
            ? "The Foreign - Buyer pass is for visitors from outside Sri Lanka. If you live in Sri Lanka, please choose the Visitor pass."
            : null;

    /// <summary>
    /// Association member passes are complimentary, so the visitor must really be a member. The member pass is NOT offered on the public
    /// form or the kiosk (staff issue it), so this only applies if it is ever opened up again.
    /// </summary>
    public static bool RequiresAssocifyMembership(PassCategoryType type) => type is PassCategoryType.AssocifyMember;
}
