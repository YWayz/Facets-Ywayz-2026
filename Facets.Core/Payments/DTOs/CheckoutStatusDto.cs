namespace Facets.Core.Payments.DTOs;

/// <summary>
/// Public polling result for the registration success page: whether the checkout invoice is settled
/// (paid or zero-fee) and the registration it belongs to, so the page can load the pass without
/// depending on client-side state carried across the gateway redirect.
/// </summary>
public sealed record CheckoutStatusDto(bool Paid, Guid RegistrationId);
