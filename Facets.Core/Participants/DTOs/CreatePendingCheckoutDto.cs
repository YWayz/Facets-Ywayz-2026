using Microsoft.AspNetCore.Http;
using static Facets.SharedKernal.AppEnums;

namespace Facets.Core.Participants.DTOs;

/// <summary>
/// Multipart ([FromForm]) payload for the pending-registration checkout (Checkpoint A2, Option A:
/// identity BEFORE payment). Carries the visitor identity fields, the event-registration fields, and
/// the uploaded identity documents (same shape the existing visitor-documents endpoint uses).
/// </summary>
public sealed class CreatePendingCheckoutDto
{
    // --- Visitor identity (maps to RegisterVisitorDto) ---
    public VisitorIdentityType VisitorIdentityType { get; set; }
    public string? NICNumber { get; set; }
    public string? PassportNumber { get; set; }
    public Guid CountryId { get; set; }
    public string FirstName { get; set; } = null!;
    public string LastName { get; set; } = null!;
    public string MobileNumber { get; set; } = null!;
    public string? CompanyName { get; set; }
    public string? Email { get; set; }
    public string? Address { get; set; }

    // --- Event registration (maps to VisitorOnlineEventRegistrationDto) ---
    public Guid PassCategoryId { get; set; }
    // A List (not an array behind IEnumerable) so a form post of EventDateIDs[0]=... can be bound.
    public List<Guid> EventDateIDs { get; set; } = new();
    public List<Guid> PavilionSessionIDs { get; set; } = new();

    /// <summary>
    /// "Pay at Event": register now and pay at the counter on arrival (no invoice is created here; the counter creates it when it takes the payment,
    /// exactly like the old online flow). Only allowed when the event has "pay later for online registration" switched on, and only for a paid pass.
    /// </summary>
    public bool PayAtEvent { get; set; }

    // --- Uploaded identity documents ---
    public List<KeyValuePair<AttachmentType, IFormFile>> Files { get; set; } = new();

    /// <summary>
    /// The mobile number proven by the contact-OTP (taken from the verified-contact JWT by the controller).
    /// Never bound from the request body - a client cannot supply it.
    /// </summary>
    [Microsoft.AspNetCore.Mvc.ModelBinding.BindNever]
    public string? VerifiedMobileNumber { get; set; }
}
