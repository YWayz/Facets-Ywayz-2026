namespace Facets.Core.Payments.DTOs;

/// <summary>
/// Provider-agnostic context passed to an <see cref="Facets.Core.Payments.Interfaces.IPaymentGateway"/>
/// when requesting a hosted-payment redirect for a pending-registration checkout.
/// </summary>
public sealed record PaymentGatewayContext(Guid InvoiceId,
                                           decimal Amount,
                                           string Currency,
                                           string Reference,
                                           string CustomerFirstName,
                                           string CustomerLastName,
                                           string CustomerPhoneNumber,
                                           string? CustomerEmail,
                                           string ReturnUrl);
