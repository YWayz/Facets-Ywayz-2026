using System.Security.Cryptography;

namespace Facets.Core.Kiosks.Services;

/// <summary>
/// Generates and hashes kiosk secrets (provisioning codes and device tokens). Only the hashes are
/// ever persisted; the raw secret is returned to the caller exactly once. Hashing is a plain SHA-256
/// over the UTF-8 bytes rendered as lowercase hex (64 chars) — the secret itself is a high-entropy
/// random value, so a salt/KDF is unnecessary and a fixed-length hex hash lookup stays index-friendly.
/// </summary>
public static class KioskSecret
{
    /// <summary>Creates a URL-safe, high-entropy random secret of the given byte length (default 32).</summary>
    public static string Generate(int byteLength = 32)
    {
        byte[] bytes = RandomNumberGenerator.GetBytes(byteLength);

        return Convert.ToBase64String(bytes)
                      .Replace('+', '-')
                      .Replace('/', '_')
                      .TrimEnd('=');
    }

    /// <summary>Returns the lowercase-hex SHA-256 hash of the supplied secret.</summary>
    public static string Hash(string secret)
    {
        byte[] hash = SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(secret));

        return Convert.ToHexString(hash).ToLowerInvariant();
    }
}
