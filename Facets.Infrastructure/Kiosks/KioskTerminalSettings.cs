namespace Facets.Infrastructure.Kiosks;

/// <summary>
/// Configuration for the kiosk card terminal. <see cref="Provider"/> selects the implementation:
/// <c>PayableEcr</c> is the real PAYable terminal; anything else resolves the dev <c>FakeKioskPaymentTerminal</c>.
/// </summary>
public sealed class KioskTerminalSettings
{
    public const string PayableEcrProvider = "PayableEcr";

    public string Provider { get; set; } = "Fake";

    /// <summary>Dev only: when true the fake terminal approves every payment the instant it is started.</summary>
    public bool AutoApprove { get; set; } = true;

    /// <summary>Settings of the PAYable ECR terminal (used when <see cref="Provider"/> is <c>PayableEcr</c>).</summary>
    public PayableEcrSettings PayableEcr { get; set; } = new();

    /// <summary>True when a real card terminal (not the fake one) takes the payments.</summary>
    public bool IsRealTerminal => string.Equals(Provider, PayableEcrProvider, StringComparison.OrdinalIgnoreCase);
}

/// <summary>
/// PAYable ECR over WebSocket. One connection from this server to PAYable's ECR network carries the payments of every terminal: each
/// request names the terminal by its serial number. Every kiosk has its own terminal, listed in <see cref="Terminals"/>.
/// </summary>
public sealed class PayableEcrSettings
{
    /// <summary>PAYable's ECR network (the "WAN" mode of their documentation).</summary>
    public string Url { get; set; } = "ws://ecr.payable.lk";

    /// <summary>The token PAYable issues for this merchant (a secret: keep it in app settings, never in git).</summary>
    public string Token { get; set; } = string.Empty;

    /// <summary>
    /// The name of this system on the ECR network. It must be unique: a second connection with the same name is refused (HTTP 429).
    /// A terminal accepts a POS name once (with its auth code) and remembers it, so keep the name stable.
    /// </summary>
    public string PosName { get; set; } = "FACETS-KIOSK";

    /// <summary>How long a payment may stay open on the terminal before the kiosk gives up, stops it and reports a time-out.</summary>
    public int PaymentTimeoutSeconds { get; set; } = 120;

    /// <summary>How long to wait for the connection to PAYable to open.</summary>
    public int ConnectTimeoutSeconds { get; set; } = 10;

    /// <summary>The terminals: one per kiosk.</summary>
    public List<PayableEcrTerminal> Terminals { get; set; } = new();
}

/// <summary>One physical PAYable terminal and the kiosk it belongs to.</summary>
public sealed class PayableEcrTerminal
{
    /// <summary>
    /// The kiosk (its provisioned device id, shown by <c>GET api/kiosk/me</c>) that uses this terminal. Leave empty for the terminal
    /// that serves every kiosk without a terminal of its own (a single-kiosk site, or the kiosk in open mode).
    /// </summary>
    public string? DeviceId { get; set; }

    /// <summary>The terminal's serial number, for example PP35271812000161.</summary>
    public string Serial { get; set; } = string.Empty;

    /// <summary>
    /// The one-time authorisation code shown in the terminal's ECR app. Needed only the first time this system talks to the terminal
    /// (or after the terminal's authorisations were revoked).
    /// </summary>
    public string? AuthCode { get; set; }
}
