using Facets.Core.Common.Interfaces;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace Facets.Api.DIServiceExtensions;

/// <summary>
/// Adds a short-lived read token to every private file address in an API response (ID documents, selfies,
/// profile photos), so the storage containers can stay private and a copied link stops working.
/// </summary>
public sealed class SignedFileUrlJsonConverter : JsonConverter<string>
{
    private readonly IFileUrlSigner _signer;

    public SignedFileUrlJsonConverter(IFileUrlSigner signer)
    {
        _signer = signer;
    }

    public override string? Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) => reader.GetString();

    public override void Write(Utf8JsonWriter writer, string value, JsonSerializerOptions options)
    {
        writer.WriteStringValue(_signer.IsPrivateFile(value) ? _signer.Sign(value) : value);
    }
}
