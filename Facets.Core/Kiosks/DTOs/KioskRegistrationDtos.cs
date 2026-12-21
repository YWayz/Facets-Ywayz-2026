using Facets.Core.Kiosks.Interfaces;
using Facets.Core.Passes.DTOs;
using Microsoft.AspNetCore.Http;
using static Facets.SharedKernal.AppEnums;

namespace Facets.Core.Kiosks.DTOs;

/// <summary>
/// Multipart ([FromForm]) payload for a kiosk walk-in registration (Checkpoint B1). Mirrors the A2
/// pending-checkout shape (visitor identity + event registration + uploaded identity documents) but
/// carries NO OTP: the device is a trusted, server-provisioned terminal.
/// </summary>
public sealed class KioskWalkInRegistrationDto
{
    // --- Visitor identity ---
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

    // --- Event registration ---
    public Guid PassCategoryId { get; set; }
    // A List (not an array behind IEnumerable) so a form post of EventDateIDs[0]=... can be bound.
    public List<Guid> EventDateIDs { get; set; } = new();
    public List<Guid> PavilionSessionIDs { get; set; } = new();

    // --- Uploaded identity documents ---
    public List<KeyValuePair<AttachmentType, IFormFile>> Files { get; set; } = new();
}

/// <summary>
/// Result of creating a kiosk registration. When <see cref="RequiresPayment"/> is false the
/// registration was finalised immediately (free pass). Otherwise it is Pending and must be finalised
/// via a terminal payment or the staff-assist fallback. <see cref="Pass"/> carries the printable pass
/// view when the registration was finalised inline (free pass); it is null while payment is pending.
/// </summary>
public sealed record KioskRegistrationCreatedDto(Guid RegistrationId,
                                                 Guid VisitorId,
                                                 Guid InvoiceId,
                                                 decimal Amount,
                                                 bool RequiresPayment,
                                                 PassViewDto? Pass = null);

/// <summary>A started kiosk terminal payment session.</summary>
public sealed record KioskTerminalSessionDto(string SessionId, Guid InvoiceId, decimal Amount);

/// <summary>
/// Poll result for a kiosk terminal payment. When the terminal reports
/// <see cref="KioskTerminalPaymentStatus.Approved"/> the registration is finalised and
/// <see cref="RegistrationFinalised"/> is true. <see cref="Pass"/> carries the printable pass view on
/// finalisation; it is null for any non-finalising poll result.
/// </summary>
public sealed record KioskTerminalStatusDto(KioskTerminalPaymentStatus Status, bool RegistrationFinalised, PassViewDto? Pass = null);

/// <summary>
/// Staff-assist fallback payload: a staff member keys in the approval reference obtained out-of-band
/// (matching the counter MakePaymentOnsite ReferenceNumber flow) when the terminal cannot report
/// the result automatically.
/// </summary>
public sealed record KioskStaffAssistPaymentDto(string ReferenceNumber, string? LastFourDigitsOfCard, string? StaffUserName = null, string? StaffPassword = null);

/// <summary>
/// Result of a staff-assist finalisation. Carries the printable pass view so the kiosk can render/print
/// the badge once the registration has been finalised.
/// </summary>
public sealed record KioskStaffAssistResultDto(PassViewDto? Pass);
