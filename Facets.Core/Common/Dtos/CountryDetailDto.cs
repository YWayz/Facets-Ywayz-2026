namespace Facets.Core.Common.Dtos;

/// <summary>A country with its ISO 3166 alpha-2 code, so a form can tie the mobile number to the selected country.</summary>
public sealed record CountryDetailDto(Guid Id, string Name, string IsoCode);
