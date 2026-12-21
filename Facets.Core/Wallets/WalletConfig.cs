namespace Facets.Core.Wallets;

/// <summary>
/// Feature flags for mobile wallet pass delivery (A3). Both ship DISABLED by default; the real
/// Apple/Google integrations are dropped in behind <see cref="Interfaces.IWalletPassService"/> later.
/// Bound from the "Wallet" configuration section.
/// </summary>
public sealed class WalletConfig
{
    public bool AppleEnabled { get; set; } = false;
    public bool GoogleEnabled { get; set; } = false;
}
