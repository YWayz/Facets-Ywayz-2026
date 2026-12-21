using Facets.SharedKernal;
using static Facets.SharedKernal.AppEnums;

namespace Facets.Core.Participants.DTOs;

/// <summary>
/// Asked for at the end of the identity step, before payment: do the ID number and mobile number clash with a visitor already on
/// record? It applies the same rules as the checkout, so the answer is the one the checkout would give, only earlier.
/// </summary>
public sealed class CheckIdentityDto
{
    public VisitorIdentityType VisitorIdentityType { get; set; }
    public string? NICNumber { get; set; }
    public string? PassportNumber { get; set; }
    public string MobileNumber { get; set; } = null!;
    public Guid PassCategoryId { get; set; }

    /// <summary>The mobile number proven by the contact OTP (from the verified-contact token). Never bound from the request body.</summary>
    [Microsoft.AspNetCore.Mvc.ModelBinding.BindNever]
    public string? VerifiedMobileNumber { get; set; }
}
