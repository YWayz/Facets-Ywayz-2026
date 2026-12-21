namespace Facets.Core.Payments.DTOs;

/// <summary>
/// Payload posted to the gateway-callback endpoint by a payment provider (PAYable) or by the dev fake
/// gateway. Finalisation keyed on <see cref="InvoiceId"/> is idempotent, so repeated callbacks are safe.
/// </summary>
public sealed record GatewayCallbackDto(Guid InvoiceId, string? GatewayReference, bool Success);
