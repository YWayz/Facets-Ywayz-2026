using Facets.Core.Common.Dtos;
using System.Data.SqlTypes;
using System.Net.Mail;
using System.Text;
using static Facets.SharedKernal.AppEnums;

namespace Facets.Core.Common;

public sealed class EmailBuilder
{
    public static EmailModel BuildOTP(string toEmailAddress, string code, string template)
    {
        StringBuilder emailBody = new(template);

        emailBody.Replace("#otp_code#", code);

        EmailModel email = new()
        {
            To = toEmailAddress,
            Subject = "Facets OTP",
            Body = emailBody.ToString(),
        };

        return email;
    }

    public static EmailModel BuildEventRegistrationCompletedMessage(string toEmailAddress,
                                                                    string eventName,
                                                                    string visitorFirstName,
                                                                    string visitorLastName,
                                                                    string visitorReference,
                                                                    VisitorIdentityType visitorIdentityType,
                                                                    string identificationNumber,
                                                                    string commaDelimeteredDates,
                                                                    string template, List<byte[]> svgBytesList,
                                                                    string? passCategory = null,
                                                                    string? referenceNumber = null,
                                                                    string? amountPaid = null,
                                                                    byte[]? qrPngBytes = null,
                                                                    string? passUrl = null,
                                                                    string? passPdfUrl = null,
                                                                    bool includeBuyerPrivileges = false,
                                                                    bool isReissue = false)
    {
        StringBuilder emailBody = new(template);

        emailBody
        .Replace("#event_name#", eventName)
        .Replace("#visitor_reference#", visitorReference)
        .Replace("#visitor_first_name#", visitorFirstName)
        .Replace("#visitor_last_name#", visitorLastName)
        .Replace("#visitor_identity_type#", visitorIdentityType.ToString())
        .Replace("#identification_number#", identificationNumber)
        .Replace("#comma_delimetered_dates#", commaDelimeteredDates)
        // A3 receipt tokens. Optional so legacy callers keep working; empty when not supplied.
        .Replace("#pass_category#", passCategory ?? string.Empty)
        .Replace("#reference_number#", referenceNumber ?? string.Empty)
        .Replace("#amount_paid#", amountPaid ?? string.Empty)
        // Pass links (view online / download PDF). Empty hrefs would be dead links, so the template
        // blocks that hold them are removed when a link is not available.
        .Replace("#pass_url#", passUrl ?? string.Empty)
        .Replace("#pass_pdf_url#", passPdfUrl ?? string.Empty);

        string body = emailBody.ToString();

        // Blocks that do not apply are taken out, not commented out: the blocks hold conditional comments (Outlook buttons) and HTML
        // comments cannot be nested.
        body = string.IsNullOrWhiteSpace(passUrl) && string.IsNullOrWhiteSpace(passPdfUrl)
            ? RemoveBlock(body, "pass-links")
            : body.Replace("<!--pass-links-start-->", string.Empty).Replace("<!--pass-links-end-->", string.Empty);

        // The buyer privileges (FACETS VIP Buyer Programme) are for buyer passes only.
        body = includeBuyerPrivileges ? body.Replace("<!--buyer-privileges-start-->", string.Empty).Replace("<!--buyer-privileges-end-->", string.Empty)
                                      : RemoveBlock(body, "buyer-privileges");

        // The one-off re-send ("Thank you for registering... Here is your updated entry pass") has its own headline and a short note about the QR code;
        // the normal registration email keeps "Congratulations!".
        body = isReissue ? body.Replace("<!--reissue-notice-start-->", string.Empty).Replace("<!--reissue-notice-end-->", string.Empty)
                         : RemoveBlock(body, "reissue-notice");

        body = isReissue ? RemoveBlock(body, "standard-heading").Replace("<!--reissue-heading-start-->", string.Empty).Replace("<!--reissue-heading-end-->", string.Empty)
                         : RemoveBlock(body, "reissue-heading").Replace("<!--standard-heading-start-->", string.Empty).Replace("<!--standard-heading-end-->", string.Empty);

        EmailModel email = new()
        {
            To = toEmailAddress,
            Subject = isReissue ? "Facets Sri Lanka - Your updated entry pass" : "Facets Sri Lanka - Event Registration Details",
            Body = body,
        };

        // The logo is shown inside the email. It is a fixed file the sender reads from its own folder, so the queue message stays small.
        email.Attachments.Add(new EmailAttachment
        {
            FileName = "facets-logo.png",
            AssetName = "facets-logo.png",
            ContentId = "facets-logo",
            ContentType = "image/png"
        });

        // The QR code as a PNG: unlike an SVG, Gmail / Outlook / iOS Mail preview it on the phone. It is shown in the body and also
        // attached, so it is still there when the mail app does not show images.
        if (qrPngBytes is { Length: > 0 })
        {
            email.Attachments.Add(new EmailAttachment
            {
                FileName = "facets-pass-qr-inline.png",
                Content = qrPngBytes,
                ContentId = "facets-pass-qr",
                ContentType = "image/png"
            });

            email.Attachments.Add(new EmailAttachment
            {
                FileName = "facets-pass-qr.png",
                Content = qrPngBytes,
                ContentType = "image/png"
            });
        }

        // The full FACETS VIP Buyer Programme sheet, for buyer passes.
        if (includeBuyerPrivileges)
        {
            email.Attachments.Add(new EmailAttachment
            {
                FileName = "facets-buyer-privileges.pdf",
                AssetName = "facets-buyer-privileges.pdf",
                ContentType = "application/pdf"
            });
        }

        // Legacy SVG attachment (no longer used by the registration email; kept for other callers).
        if (svgBytesList != null && svgBytesList.Count > 0)
        {
            for (int i = 0; i < svgBytesList.Count; i++)
            {
                // Generate a unique filename for each attachment
                string fileName = $"event-qr-{i + 1}.svg";
                email.Attachments.Add(new EmailAttachment
                {
                    FileName = fileName,
                    Content = svgBytesList[i],
                    ContentType = "image/svg+xml"
                });
            }
        }

        return email;
    }

    /// <summary>
    /// "Registration received, pay at the counter": sent when a visitor registers with Pay at Event. Registration details only: no QR code (the entry pass
    /// is issued and emailed when the counter takes the payment), no buyer benefits, nothing attached except the logo shown in the header.
    /// </summary>
    public static EmailModel BuildPayAtEventRegistrationMessage(string toEmailAddress,
                                                                string eventName,
                                                                string visitorFirstName,
                                                                string visitorLastName,
                                                                string visitorReference,
                                                                VisitorIdentityType visitorIdentityType,
                                                                string identificationNumber,
                                                                string commaDelimeteredDates,
                                                                string passCategory,
                                                                string amountDue,
                                                                string? pavilionSessionsHtml,
                                                                string template)
    {
        static string H(string? value) => System.Net.WebUtility.HtmlEncode(value ?? string.Empty);

        StringBuilder emailBody = new(template);

        emailBody
        .Replace("#event_name#", H(eventName))
        .Replace("#visitor_reference#", H(visitorReference))
        .Replace("#visitor_first_name#", H(visitorFirstName))
        .Replace("#visitor_last_name#", H(visitorLastName))
        .Replace("#visitor_identity_type#", visitorIdentityType.ToString())
        .Replace("#identification_number#", H(identificationNumber))
        .Replace("#comma_delimetered_dates#", H(commaDelimeteredDates))
        .Replace("#pass_category#", H(passCategory))
        .Replace("#amount_due#", H(amountDue))
        .Replace("#pavilion_sessions#", pavilionSessionsHtml ?? string.Empty);   // already encoded by the caller (it holds line breaks)

        string body = emailBody.ToString();

        body = string.IsNullOrWhiteSpace(pavilionSessionsHtml)
            ? RemoveBlock(body, "pavilion-sessions")
            : body.Replace("<!--pavilion-sessions-start-->", string.Empty).Replace("<!--pavilion-sessions-end-->", string.Empty);

        EmailModel email = new()
        {
            To = toEmailAddress,
            Subject = "Facets Sri Lanka - Registration received, pay at the counter",
            Body = body,
        };

        email.Attachments.Add(new EmailAttachment
        {
            FileName = "facets-logo.png",
            AssetName = "facets-logo.png",
            ContentId = "facets-logo",
            ContentType = "image/png"
        });

        return email;
    }

    /// <summary>Removes everything between <c>&lt;!--name-start--&gt;</c> and <c>&lt;!--name-end--&gt;</c>, markers included.</summary>
    private static string RemoveBlock(string html, string name) =>
        System.Text.RegularExpressions.Regex.Replace(html, $"<!--{name}-start-->.*?<!--{name}-end-->", string.Empty, System.Text.RegularExpressions.RegexOptions.Singleline);

    public static EmailModel BuildCancellationEmailMessage(string toEmailAddress,
                                                                   string eventName,
                                                                   string visitorFirstName,
                                                                   string visitorLastName,
                                                                   string visitorReference,
                                                                   VisitorIdentityType visitorIdentityType,
                                                                   string identificationNumber,
                                                                   string commaDelimeteredDates,
                                                                   string template)
    {
        StringBuilder emailBody = new(template);

        emailBody
        .Replace("#event_name#", eventName)
        .Replace("#visitor_reference#", visitorReference)
        .Replace("#visitor_first_name#", visitorFirstName)
        .Replace("#visitor_last_name#", visitorLastName)
        .Replace("#visitor_identity_type#", visitorIdentityType.ToString())
        .Replace("#identification_number#", identificationNumber)
        .Replace("#comma_delimetered_dates#", commaDelimeteredDates);

        EmailModel email = new()
        {
            To = toEmailAddress,
            Subject = "Facets Sri Lanka - Event Registration Details",
            Body = emailBody.ToString(),
        };
        return email;
    }
}
