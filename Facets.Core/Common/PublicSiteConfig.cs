namespace Facets.Core.Common;

/// <summary>
/// The public website address used for links inside emails (e.g. "https://facetssrilanka.com").
/// Bound from the "PublicSite" configuration section. When empty, the request-derived front-end
/// URL is used, which is wrong behind an internal hostname — so set it in production.
/// </summary>
public sealed class PublicSiteConfig
{
    public string BaseUrl { get; set; } = string.Empty;
}
