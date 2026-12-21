using static Facets.SharedKernal.AppEnums;

namespace Facets.Core.Participants.DTOs;

/// <summary>
/// Describes the confirmed payment that finalises a checkout invoice. Used by both the A2 online
/// gateway/zero-fee path (Card, online) and the B1 kiosk path (Card, onsite / terminal / staff-assist).
/// </summary>
public sealed record CheckoutFinalisationContext(Guid InvoiceId,
                                                 PaymentMethod PaymentMethod,
                                                 bool IsOnlinePayment,
                                                 string? PaymentReference,
                                                 string? LastFourDigitsOfCard);
