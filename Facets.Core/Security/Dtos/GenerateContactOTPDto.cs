namespace Facets.Core.Security.Dtos;

public sealed record GenerateContactOTPDto(string MobileNumber, string? Email);
