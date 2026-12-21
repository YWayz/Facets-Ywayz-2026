using System.Net.Mail;

namespace Facets.Core.Common.Dtos;

public sealed class EmailModel
{
    public string Body { get; init; } = null!;
    public string To { get; init; } = null!;
    public string Subject { get; init; } = null!;

    /// <summary>Optional blind copy (used by the one-off re-send, so the sender can see exactly what went out).</summary>
    public string? Bcc { get; set; }
    public List<EmailAttachment> Attachments { get; set; } = new List<EmailAttachment>();
}
public class EmailAttachment
{
    public string FileName { get; set; }

    /// <summary>The file itself. Left empty when <see cref="AssetName"/> is used (large fixed files are not put in the queue message).</summary>
    public byte[]? Content { get; set; }

    public string ContentType { get; set; }

    /// <summary>
    /// Name of a fixed file shipped with the function app (EmailTemplates/assets), for example the logo or the buyer privileges flyer.
    /// The sender loads it at send time, so the queue message stays small.
    /// </summary>
    public string? AssetName { get; set; }

    /// <summary>When set the file is shown inside the email body (<c>&lt;img src="cid:..."&gt;</c>) instead of listed as an attachment.</summary>
    public string? ContentId { get; set; }
}
