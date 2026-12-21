namespace Facets.Infrastructure.PaymentGateways;

/// <summary>
/// Placeholder settings for the PAYable gateway. Bound from the "PayableSettings" configuration
/// section exactly like <see cref="Facets.Infrastructure.OnePay.OnePaySettings"/>.
/// <para>
/// NOTE: PAYable credentials/docs are not yet available. These are non-secret placeholders only;
/// real secret values must be supplied via user-secrets / environment / key-vault, never committed.
/// The exact set of fields (and the request signing/hash scheme) will be finalised when the
/// PAYable integration documentation arrives — see <see cref="PayableGateway"/> TODOs.
/// </para>
/// </summary>
public sealed class PayableSettings
{
    public string AppId { get; set; } = null!;
    public string Secret { get; set; } = null!;
    public string BaseURL { get; set; } = null!;

    // TODO(PAYable): add the remaining fields once the PAYable API docs are available, e.g.
    //   HashSalt / CheckValueSalt, PaymentRequestEndPoint, NotificationUrl, ReturnUrl, MerchantKey.
}
