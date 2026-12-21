using Facets.Core.Common.Interfaces;

namespace Facets.Api.Services;

public sealed class HostEnvironmentInfo : IHostEnvironmentInfo
{
    private readonly IWebHostEnvironment _env;

    public HostEnvironmentInfo(IWebHostEnvironment env)
    {
        _env = env;
    }

    public bool IsDevelopment => _env.IsDevelopment();
}
