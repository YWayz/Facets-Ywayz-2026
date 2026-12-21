namespace Facets.Core.Passes.DTOs;

/// <summary>
/// A rendered pass document (A3). Carries the binary payload and metadata the API layer needs to
/// return it as a file download.
/// </summary>
public sealed record PassDocumentDto(byte[] Content, string FileName, string ContentType);
