using System.Text.RegularExpressions;
using Facets.Core.Common;
using Facets.Core.Common.Dtos;
using Xunit;
using static Facets.SharedKernal.AppEnums;

namespace Facets.Infrastructure.Tests;

/// <summary>The registration email built from the real template: what it says and what it carries for each kind of registration.</summary>
public sealed class EmailBuilderTests
{
    private static string Template()
    {
        var dir = new DirectoryInfo(AppContext.BaseDirectory);

        while (dir is not null && File.Exists(Path.Combine(dir.FullName, "Facets.sln")) is false) dir = dir.Parent;

        Assert.NotNull(dir);

        return File.ReadAllText(Path.Combine(dir!.FullName, "Facets.Core", "EmailTemplates", "VisitorRegistrationSuccessEmailTemplate.html"));
    }

    private static EmailModel Build(bool buyer, bool reissue, bool withLink = true) =>
        EmailBuilder.BuildEventRegistrationCompletedMessage(toEmailAddress: "buyer@example.test",
                                                            eventName: "FACETS SRI LANKA 2027",
                                                            visitorFirstName: "Jane",
                                                            visitorLastName: "Sample",
                                                            visitorReference: "261204-780834",
                                                            visitorIdentityType: VisitorIdentityType.Passport,
                                                            identificationNumber: "SMPL123456",
                                                            commaDelimeteredDates: "04-Jan-2027, 05-Jan-2027",
                                                            Template(),
                                                            new List<byte[]>(),
                                                            passCategory: buyer ? "Foreign - Buyer" : "Visitor",
                                                            referenceNumber: "INV-1",
                                                            amountPaid: buyer ? "Complimentary" : "LKR 5,000.00",
                                                            qrPngBytes: new byte[] { 1, 2, 3, 4 },
                                                            passUrl: withLink ? "https://example.test/registration/pass?t=abc" : null,
                                                            passPdfUrl: null,
                                                            includeBuyerPrivileges: buyer,
                                                            isReissue: reissue);

    [Fact]
    public void A_reissued_buyer_email_says_here_is_the_updated_pass_and_carries_the_privileges_and_the_flyer()
    {
        var email = Build(buyer: true, reissue: true);

        Assert.Equal("Facets Sri Lanka - Your updated entry pass", email.Subject);
        // the re-send wording: no "Congratulations", no talk of the earlier email or QR code
        Assert.Contains("Thank you for registering for", email.Body);
        Assert.Contains("FACETS SRI LANKA 2027", email.Body);
        Assert.Contains("Here is your updated entry pass.", email.Body);
        Assert.Contains("Please use the QR code in this email at the entrance.", email.Body);
        Assert.DoesNotContain("Congratulations", email.Body);
        Assert.DoesNotContain("replaces the registration email", email.Body);
        Assert.DoesNotContain("earlier email", email.Body);
        Assert.DoesNotContain("will no longer work", email.Body);
        Assert.Contains("Exclusive privileges", email.Body);
        Assert.Contains("Foreign - Buyer", email.Body);
        Assert.Contains("Jane Sample", email.Body);
        Assert.Contains("261204-780834", email.Body);

        Assert.Contains(email.Attachments, a => a.ContentId == "facets-logo" && a.AssetName == "facets-logo.png");
        Assert.Contains(email.Attachments, a => a.ContentId == "facets-pass-qr" && a.Content is { Length: > 0 });
        Assert.Contains(email.Attachments, a => a.FileName == "facets-pass-qr.png" && a.ContentId is null);
        Assert.Contains(email.Attachments, a => a.FileName == "facets-buyer-privileges.pdf" && a.AssetName == "facets-buyer-privileges.pdf" && a.ContentType == "application/pdf");
    }

    [Fact]
    public void A_first_time_registration_email_keeps_its_congratulations_and_has_no_updated_pass_wording()
    {
        var email = Build(buyer: true, reissue: false);

        Assert.Equal("Facets Sri Lanka - Event Registration Details", email.Subject);
        Assert.Contains("Congratulations!", email.Body);
        Assert.Contains("You have successfully registered for", email.Body);
        Assert.DoesNotContain("updated entry pass", email.Body);
        Assert.DoesNotContain("Thank you for registering for", email.Body);
        Assert.DoesNotContain("reissue-notice", email.Body);
        Assert.DoesNotContain("reissue-heading", email.Body);
        Assert.DoesNotContain("standard-heading", email.Body);
    }

    [Theory]
    [InlineData(true, false)]
    [InlineData(true, true)]
    public void A_buyer_email_carries_the_SriLankan_Airlines_offer_with_its_link(bool buyer, bool reissue)
    {
        var body = Build(buyer: buyer, reissue: reissue).Body;

        Assert.Contains("Fly with SriLankan Airlines", body);
        Assert.Contains("https://www.srilankan.com/en_uk/special-offers/promotion/facets-2027", body);
        Assert.Contains("Up to <strong>20% off</strong> Economy Class", body);
        Assert.Contains("Up to <strong>10% off</strong> Business Class", body);
    }

    [Fact]
    public void A_visitor_email_has_no_SriLankan_Airlines_offer()
    {
        var body = Build(buyer: false, reissue: false).Body;

        Assert.DoesNotContain("Fly with SriLankan Airlines", body);
        Assert.DoesNotContain("srilankan.com", body);
    }

    [Fact]
    public void A_visitor_pass_gets_no_buyer_privileges_flyer_or_buyer_contact_line()
    {
        var email = Build(buyer: false, reissue: false);

        Assert.DoesNotContain("Exclusive privileges", email.Body);
        Assert.DoesNotContain("Buyer privileges:", email.Body);
        Assert.DoesNotContain("buyer-privileges", email.Body);
        Assert.DoesNotContain(email.Attachments, a => a.FileName == "facets-buyer-privileges.pdf");

        // the pass itself is still there
        Assert.Contains("LKR 5,000.00", email.Body);
        Assert.Contains(email.Attachments, a => a.ContentId == "facets-pass-qr");
    }

    [Fact]
    public void Without_a_pass_link_the_link_button_is_left_out_and_no_empty_link_remains()
    {
        var withLink = Build(buyer: true, reissue: false, withLink: true);
        var without = Build(buyer: true, reissue: false, withLink: false);

        Assert.Contains("https://example.test/registration/pass?t=abc", withLink.Body);
        Assert.DoesNotContain("View or download my pass", without.Body);
        Assert.DoesNotContain("pass-links", without.Body);
    }

    [Theory]
    [InlineData(true, true)]
    [InlineData(true, false)]
    [InlineData(false, false)]
    public void No_placeholder_is_left_unfilled_and_no_marker_comment_is_left_behind(bool buyer, bool reissue)
    {
        var body = Build(buyer, reissue).Body;

        Assert.Empty(Regex.Matches(body, "#[a-z_]+#").Select(m => m.Value));
        Assert.DoesNotContain("-start-->", body);
        Assert.DoesNotContain("-end-->", body);
    }

    // ---------- "Registration received, pay at the counter" (Pay at Event) ----------

    private static string PayAtEventTemplate()
    {
        var dir = new DirectoryInfo(AppContext.BaseDirectory);

        while (dir is not null && File.Exists(Path.Combine(dir.FullName, "Facets.sln")) is false) dir = dir.Parent;

        return File.ReadAllText(Path.Combine(dir!.FullName, "Facets.Core", "EmailTemplates", "VisitorPayAtEventEmailTemplate.html"));
    }

    private static EmailModel BuildPayAtEvent(string? pavilions = null, string firstName = "Nimal") =>
        EmailBuilder.BuildPayAtEventRegistrationMessage(toEmailAddress: "visitor@example.test",
                                                        eventName: "FACETS SRI LANKA 2027",
                                                        visitorFirstName: firstName,
                                                        visitorLastName: "Perera",
                                                        visitorReference: "261204-780834",
                                                        visitorIdentityType: VisitorIdentityType.NIC,
                                                        identificationNumber: "199512345678",
                                                        commaDelimeteredDates: "04-Jan-2027, 05-Jan-2027",
                                                        passCategory: "Visitor",
                                                        amountDue: "LKR 5,000.00",
                                                        pavilionSessionsHtml: pavilions,
                                                        template: PayAtEventTemplate());

    [Fact]
    public void The_pay_at_event_email_has_the_registration_details_and_the_amount_due_but_no_QR_code_and_no_benefits()
    {
        var email = BuildPayAtEvent();

        Assert.Equal("Facets Sri Lanka - Registration received, pay at the counter", email.Subject);
        Assert.Contains("Nimal Perera", email.Body);
        Assert.Contains("199512345678", email.Body);
        Assert.Contains("LKR 5,000.00", email.Body);
        Assert.Contains("261204-780834", email.Body);

        // nothing that belongs to the entry pass or to buyers
        Assert.DoesNotContain("cid:facets-pass-qr", email.Body);
        Assert.DoesNotContain("Privileges", email.Body, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("buyer", email.Body, StringComparison.OrdinalIgnoreCase);

        // the only attachment is the logo shown in the header
        var attachment = Assert.Single(email.Attachments);
        Assert.Equal("facets-logo", attachment.ContentId);
    }

    [Fact]
    public void The_pavilion_row_is_shown_only_when_a_session_was_booked()
    {
        Assert.DoesNotContain("Pavilion sessions", BuildPayAtEvent().Body);

        var withSession = BuildPayAtEvent("Gem Pavilion: 04 Jan 2027, 10:00 AM &ndash; 12:00 PM").Body;

        Assert.Contains("Pavilion sessions", withSession);
        Assert.Contains("Gem Pavilion: 04 Jan 2027", withSession);
    }

    [Fact]
    public void The_pay_at_event_email_has_no_unfilled_placeholder_or_marker_and_encodes_the_visitors_name()
    {
        foreach (var pavilions in new string?[] { null, "Gem Pavilion: 04 Jan 2027" })
        {
            var body = BuildPayAtEvent(pavilions, firstName: "<b>Nim&al</b>").Body;

            Assert.Empty(Regex.Matches(body, "#[a-z_]+#").Select(m => m.Value));
            Assert.DoesNotContain("-start-->", body);
            Assert.DoesNotContain("-end-->", body);
            Assert.DoesNotContain("<b>Nim&al</b>", body);
            Assert.Contains("&lt;b&gt;Nim&amp;al&lt;/b&gt;", body);
        }
    }

    [Fact]
    public void Preview_files_are_written_when_asked_for()
    {
        string? dir = Environment.GetEnvironmentVariable("FACETS_EMAIL_PREVIEW_DIR");

        if (string.IsNullOrWhiteSpace(dir)) return;

        Directory.CreateDirectory(dir);

        File.WriteAllText(Path.Combine(dir, "resend-buyer.html"), Build(buyer: true, reissue: true).Body.Replace("cid:facets-logo", "logo.png").Replace("cid:facets-pass-qr", "qr.png"));
        File.WriteAllText(Path.Combine(dir, "first-registration-buyer.html"), Build(buyer: true, reissue: false).Body.Replace("cid:facets-logo", "logo.png").Replace("cid:facets-pass-qr", "qr.png"));
    }
}
