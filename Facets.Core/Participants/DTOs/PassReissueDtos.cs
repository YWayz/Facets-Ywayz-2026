namespace Facets.Core.Participants.DTOs;

/// <summary>
/// Re-sends the registration email, with a signed pass, to registrations that were made before the new registration email existed
/// (their email had the old template, no usable QR code and no buyer flyer). Safe by default: nothing is changed or sent unless
/// <see cref="DryRun"/> is false AND <see cref="Confirm"/> is true.
/// </summary>
public sealed class PassReissueRequestDto
{
    /// <summary>True (default): only report what would be sent. Nothing is changed and nothing is sent.</summary>
    public bool DryRun { get; set; } = true;

    /// <summary>A real send needs this too, so one flag alone can never send.</summary>
    public bool Confirm { get; set; }

    /// <summary>Send to at most this many registrations in this call (capped at 100: run it again for the next batch).</summary>
    public int? Limit { get; set; }

    /// <summary>Only these registrations (for a test on one registration, or to retry a failed one).</summary>
    public List<Guid>? RegistrationIds { get; set; }

    /// <summary>
    /// By default a registration that already has a signed pass is skipped: it received the new email, or was already re-issued, so a
    /// second run never sends twice. Set this to send to one again.
    /// </summary>
    public bool IncludeAlreadyReissued { get; set; }

    /// <summary>
    /// Every email is blind-copied to this address (required for a real send), so the sender can see exactly who it went to.
    /// Passed with each call; it is not stored anywhere.
    /// </summary>
    public string? BccAddress { get; set; }

    /// <summary>Show the full email addresses in the result (default: masked). For the recipient list checked before sending.</summary>
    public bool ShowFullEmails { get; set; }

    /// <summary>Pause between emails, so the mail account's sending limits are respected (default 500 ms).</summary>
    public int PauseMilliseconds { get; set; } = 500;
}

/// <summary>What happened (or would happen) to one registration. The email address is masked.</summary>
public sealed record PassReissueItemDto(Guid RegistrationId, string VisitorName, string Email, string PassCategory, string Outcome);

public sealed record PassReissueResultDto(bool DryRun, int Matched, int Considered, int Queued, int Skipped, int Failed, IReadOnlyList<PassReissueItemDto> Items);
