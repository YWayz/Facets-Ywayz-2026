namespace Facets.Core.Payments.DTOs;

/// <summary>
/// The redirect returned by a payment gateway. The caller sends the browser to <see cref="RedirectUrl"/>
/// to complete payment on the gateway's hosted page.
/// </summary>
public sealed record PaymentGatewayRedirect(string RedirectUrl);
