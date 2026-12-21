namespace Facets.Core.Participants.DTOs;

/// <summary>
/// Result of creating a pending checkout. When <see cref="RequiresPayment"/> is false the invoice was
/// zero-fee and has already been finalised (registration confirmed, pass token issued); otherwise the
/// caller proceeds to initiate payment for <see cref="InvoiceId"/>.
/// </summary>
public sealed record CheckoutCreatedDto(Guid RegistrationId,
                                        Guid VisitorId,
                                        Guid InvoiceId,
                                        decimal Amount,
                                        bool RequiresPayment,
                                        bool PayAtEvent = false);
