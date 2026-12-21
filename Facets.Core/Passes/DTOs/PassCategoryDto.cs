using Facets.Core.Passes.Entities;
using static Facets.SharedKernal.AppEnums;

namespace Facets.Core.Passes.DTOs;

public sealed record PassCategoryDto(Guid Id,
                                     Guid EventId,
                                     string Name,
                                     string? Description,
                                     VisitorPassCategoryType VisitorPassCategoryType,
                                     string Color,
                                     bool isDefault = false,
                                     string passTypeName = null,
                                     IReadOnlyCollection<PassCategorySettingsDto> PassCategorySettings = null,
                                     IReadOnlyCollection<PassCategoryPavilionSettingsDto> PassCategoryPavilionSettings = null)
{
    /// <summary>True for the Foreign - Buyer pass: not for visitors who live in Sri Lanka (the public form does not offer Sri Lanka for it).</summary>
    public bool ForeignOnly { get; init; }
}
