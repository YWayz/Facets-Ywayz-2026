using Facets.Core.Passes.DTOs;
using Facets.SharedKernal.Responses;

namespace Facets.Core.Passes.Interfaces;

/// <summary>
/// Renders a downloadable pass document (A3). The current implementation produces a PDF, but callers
/// depend only on this abstraction so the renderer is swappable.
/// </summary>
public interface IPassDocumentService
{
    /// <summary>
    /// Builds the pass PDF for a Confirmed registration that has an issued signed pass token.
    /// Returns NotFound when the registration does not exist, is not Confirmed, or has no token.
    /// </summary>
    Task<ResponseResult<PassDocumentDto>> GeneratePassPdf(Guid registrationId, CancellationToken token);

    /// <summary>
    /// Returns the on-screen pass view (signed token + display fields + reference) for the public
    /// success/pass screen. Same guard as the PDF: Confirmed registration with an issued token, else NotFound.
    /// </summary>
    Task<ResponseResult<PassViewDto>> GetPassView(Guid registrationId, CancellationToken token);
}
