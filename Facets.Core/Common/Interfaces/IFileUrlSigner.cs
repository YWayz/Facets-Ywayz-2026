namespace Facets.Core.Common.Interfaces;

/// <summary>
/// Stored file addresses (ID documents, selfies, profile photos) point at private storage. Anything sent to a
/// browser goes through here first, so the link works for a short time and then stops working.
/// </summary>
public interface IFileUrlSigner
{
    /// <summary>Returns the address with a short-lived read token added. Addresses that are not private files are returned unchanged.</summary>
    string Sign(string url);

    /// <summary>True when the address is a file in this application's storage that needs a token to be read.</summary>
    bool IsPrivateFile(string value);
}
