namespace Facets.Core.Security;

public sealed class PassOtpConfig
{
    public bool DevBypassEnabled { get; set; }
    public string DevBypassCode { get; set; } = "000000";
}
