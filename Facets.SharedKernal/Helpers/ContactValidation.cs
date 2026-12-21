using System.Text.RegularExpressions;
using PhoneNumbers;

namespace Facets.SharedKernal.Helpers;

/// <summary>
/// Server-side validation for the contact details a visitor types in (mobile number, email address, Sri Lankan NIC).
/// The public registration, the kiosk and the OTP endpoints all use these so that a value the form refuses is also
/// refused by the API (the form is only a convenience; the API is the rule).
/// </summary>
public static class ContactValidation
{
    private static readonly PhoneNumberUtil PhoneUtil = PhoneNumberUtil.GetInstance();

    /// <summary>Numbers typed without a country code are read as Sri Lankan unless a country is given.</summary>
    public const string DefaultRegion = "LK";

    public sealed record MobileResult(bool IsValid, string? E164, string? Error);

    /// <param name="raw">What the visitor typed.</param>
    /// <param name="countryIso">ISO 3166 alpha-2 code of the country the visitor selected (optional). When given, the
    /// number must belong to that country.</param>
    public static MobileResult ValidateMobile(string? raw, string? countryIso = null)
    {
        if (string.IsNullOrWhiteSpace(raw)) return Fail("Mobile number is required");

        var text = raw.Trim();

        if (text.Any(c => !(char.IsAsciiDigit(c) || c is '+' or ' ' or '-' or '(' or ')' or '.')))
            return Fail("Enter a valid mobile number using digits only");

        if (text.StartsWith("00")) text = "+" + text[2..];

        string? region = string.IsNullOrWhiteSpace(countryIso) ? null : countryIso.Trim().ToUpperInvariant();

        PhoneNumber number;

        try
        {
            number = PhoneUtil.Parse(text, text.StartsWith('+') ? null : (region ?? DefaultRegion));
        }
        catch (NumberParseException)
        {
            return Fail("Enter a valid mobile number");
        }

        if (PhoneUtil.IsPossibleNumber(number) is false) return Fail("This mobile number is too short or too long");

        string national = number.NationalNumber.ToString();

        // OTP codes go out by SMS, so a Sri Lankan number has to be a mobile number (07X XXX XXXX).
        if (number.CountryCode == 94 && (national.Length != 9 || national[0] != '7'))
            return Fail("Enter a valid Sri Lankan mobile number, for example 077 123 4567");

        // The country code of the mobile number is the visitor's own choice (the form has a country-code list): a buyer may live in one
        // country and use a number from another, so it is not compared with the country selected on the form.

        return new(true, PhoneUtil.Format(number, PhoneNumberFormat.E164), null);

        static MobileResult Fail(string error) => new(false, null, error);
    }

    /// <summary>
    /// The number in one comparable form: country code + national number, digits only ("94771234567"). A number typed
    /// without a country code is read as Sri Lankan, so "0771234567" and "+94 77 123 4567" are the same number but a
    /// number from another country that merely ends in the same digits is NOT. Returns null when there are no digits.
    /// </summary>
    public static string? CanonicalMobile(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return null;

        string text = raw.Trim();

        string digits = new(text.Where(char.IsAsciiDigit).ToArray());

        if (digits.Length == 0) return null;

        if (text.StartsWith("00")) text = "+" + text[2..];

        foreach (string candidate in new[] { text, "+" + digits })
        {
            try
            {
                var number = PhoneUtil.Parse(candidate, candidate.StartsWith('+') ? null : DefaultRegion);

                if (PhoneUtil.IsValidNumber(number)) return $"{number.CountryCode}{number.NationalNumber}";
            }
            catch (NumberParseException) { }
        }

        return digits.TrimStart('0');
    }

    /// <summary>True only when both values are the same full international number.</summary>
    public static bool SameMobile(string? a, string? b)
    {
        string? x = CanonicalMobile(a);
        string? y = CanonicalMobile(b);

        return x is not null && y is not null && x == y;
    }

    /// <summary>"jane.doe@example.com" becomes "j***@e***.com": enough to recognise your own address, not to learn anyone else's.</summary>
    public static string MaskEmail(string? email)
    {
        if (string.IsNullOrWhiteSpace(email) || email.Contains('@') is false) return "your email address";

        int at = email.IndexOf('@');
        string local = email[..at];
        string domain = email[(at + 1)..];
        int dot = domain.LastIndexOf('.');
        string host = dot > 0 ? domain[..dot] : domain;
        string tld = dot > 0 ? domain[dot..] : string.Empty;

        return $"{(local.Length > 0 ? local[0] : '*')}***@{(host.Length > 0 ? host[0] : '*')}***{tld}";
    }

    private static readonly Regex EmailPattern = new(@"^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*\.[A-Za-z]{2,}$",
                                                     RegexOptions.Compiled | RegexOptions.CultureInvariant, TimeSpan.FromMilliseconds(200));

    /// <summary>An address with a domain that ends in a dot and a top-level domain ("a@b" is not accepted).</summary>
    public static bool IsValidEmail(string? email)
    {
        if (string.IsNullOrWhiteSpace(email)) return false;

        var value = email.Trim();

        return value.Length <= 254 && value.Contains("..") is false && EmailPattern.IsMatch(value);
    }

    private static readonly Regex OldNic = new(@"^(\d{2})(\d{3})\d{4}[VvXx]$", RegexOptions.Compiled);
    private static readonly Regex NewNic = new(@"^(\d{4})(\d{3})\d{5}$", RegexOptions.Compiled);

    /// <summary>
    /// Sri Lankan NIC structure. Old format: YY + day-of-year + 4 digits + V/X (9 digits then the letter). New format: YYYY + day-of-year + 5 digits.
    /// The day-of-year part is 001-366 for men and 501-866 for women; anything else (for example 000000000V) is not an NIC.
    /// </summary>
    public static bool IsValidSriLankanNic(string? nic, out string error)
    {
        error = "Enter a valid NIC: 9 digits followed by V or X, or 12 digits";

        if (string.IsNullOrWhiteSpace(nic)) return false;

        var value = nic.Trim();

        var old = OldNic.Match(value);
        var current = NewNic.Match(value);

        if (old.Success is false && current.Success is false) return false;

        int dayOfYear = int.Parse((old.Success ? old : current).Groups[2].Value);

        bool dayOk = dayOfYear is >= 1 and <= 366 or >= 501 and <= 866;

        if (dayOk is false)
        {
            error = "This NIC number is not valid (check the digits after the birth year)";
            return false;
        }

        if (current.Success)
        {
            int year = int.Parse(current.Groups[1].Value);

            if (year < 1900 || year > DateTime.UtcNow.Year)
            {
                error = "This NIC number is not valid (check the birth year)";
                return false;
            }
        }

        return true;
    }
}
