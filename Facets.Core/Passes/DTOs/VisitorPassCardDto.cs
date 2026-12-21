namespace Facets.Core.Passes.DTOs;

/// <summary>
/// Everything the printed counter pass shows (the redesigned 92 x 140 mm badge). The signed QR is fetched separately
/// (it is the same pass token the email pass and the kiosk badge carry).
/// </summary>
public sealed record VisitorPassCardDto(string EventName,
                                        string FullName,
                                        string? CompanyName,
                                        string CountryName,
                                        string IdentityLabel,
                                        string IdentityNumber,
                                        string PassCategoryName,
                                        string PassCategoryColor,
                                        DateTimeOffset PassDate,
                                        IReadOnlyList<DateTimeOffset> ValidDays,
                                        string VisitorReference,
                                        string GeneratedOn,
                                        string? PhotoDataUrl);
