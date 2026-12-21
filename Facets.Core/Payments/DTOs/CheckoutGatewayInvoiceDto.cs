using static Facets.SharedKernal.AppEnums;

namespace Facets.Core.Payments.DTOs;

/// <summary>
/// Projection of an invoice (and its visitor) used to build a <see cref="PaymentGatewayContext"/>
/// when initiating payment for a pending checkout.
/// </summary>
public sealed record CheckoutGatewayInvoiceDto(Guid InvoiceId,
                                               decimal TotalAmount,
                                               string ReferenceNumber,
                                               PaymentStatus PaymentStatus,
                                               string FirstName,
                                               string LastName,
                                               string MobileNumber,
                                               string? Email);
