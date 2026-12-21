namespace Facets.Infrastructure.PaymentGateways;

/// <summary>
/// Selects which <see cref="Facets.Core.Payments.Interfaces.IPaymentGateway"/> implementation is
/// active. Bound from the "PaymentGateway" configuration section.
/// Valid values: "Fake" (default, dev/testing), "OnePay", "Payable".
/// </summary>
public sealed class PaymentGatewaySettings
{
    public string Provider { get; set; } = "Fake";

    /// <summary>
    /// The fake gateway (and its unsigned callback) works outside Development only when this is set
    /// explicitly. It exists so a non-production Azure copy can be tested with mock payments; it must
    /// never be set on a real environment.
    /// </summary>
    public bool AllowFake { get; set; }

    public bool IsFakeUsable(bool isDevelopment) =>
        string.Equals(Provider, "Fake", StringComparison.OrdinalIgnoreCase) && (isDevelopment || AllowFake);
}
