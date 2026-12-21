using static Facets.SharedKernal.AppEnums;

namespace Facets.Core.Passes.DTOs;

/// <summary>
/// Projection of everything needed to render a visitor pass document (A3): the event, the visitor,
/// the pass category, the permitted event dates, the registration lifecycle status and the stored
/// signed pass token. The reference number is sourced separately from the invoice.
/// </summary>
public sealed record PassDocumentDataDto(Guid RegistrationId,
                                         string EventName,
                                         string VisitorFirstName,
                                         string VisitorLastName,
                                         string PassCategoryName,
                                         string? PassToken,
                                         RegistrationStatus Status,
                                         IReadOnlyList<DateTimeOffset> EventDates,
                                         string? CountryName = null);
