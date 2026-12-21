using static Facets.SharedKernal.AppEnums;

namespace Facets.Core.Participants.DTOs;

/// <summary>Database projection for the printed counter pass (the photo is loaded from storage afterwards).</summary>
public sealed record PassCardVisitorDto(string EventName,
                                        string FirstName,
                                        string LastName,
                                        string? CompanyName,
                                        string CountryName,
                                        VisitorIdentityType VisitorIdentityType,
                                        string? NICNumber,
                                        string? PassportNumber,
                                        string PassCategoryName,
                                        string PassCategoryColor,
                                        DateTimeOffset PassDate,
                                        List<DateTimeOffset> ValidDays,
                                        string VisitorReference,
                                        string? ProfileImage);
