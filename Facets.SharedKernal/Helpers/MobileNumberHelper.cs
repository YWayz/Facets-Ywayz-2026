namespace Facets.SharedKernal.Helpers;

public static class MobileNumberHelper
{
    public static readonly string[] SLCodes = { "0094", "+94", "94" };

    public static bool IsSriLankaNumber(string mobileNumber)
    {
        // Anything that is not made of digits and the usual separators is not a phone number at all (this used to be
        // treated as Sri Lankan because it was "short", which sent text like "abcxyz" to the SMS gateway).
        if (string.IsNullOrWhiteSpace(mobileNumber) ||
            mobileNumber.Any(c => !(char.IsAsciiDigit(c) || c is '+' or ' ' or '-' or '(' or ')' or '.'))) return false;

        return SLCodes.Any(c => mobileNumber.StartsWith(c)) ||
               mobileNumber.Length <= AppConstants.TextIt.MaximumLengthOfSriLankaPhoneNumberWithoutCountryCode;
    }
}
