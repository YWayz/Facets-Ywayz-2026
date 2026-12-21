namespace Facets.Core.Passes.DTOs;

/// <summary>
/// On-screen pass view for the public success/pass screen (A4). Carries the signed pass token (the
/// frontend renders the QR from it) plus the display fields and the receipt reference. Only returned
/// for a Confirmed registration that has an issued token.
/// </summary>
public sealed record PassViewDto(Guid RegistrationId,
                                 string EventName,
                                 string VisitorFirstName,
                                 string VisitorLastName,
                                 string PassCategoryName,
                                 string PassToken,
                                 string ReferenceNumber,
                                 IReadOnlyList<string> EventDates,
                                 string? CountryName = null,
                                 decimal? AmountPaid = null);
