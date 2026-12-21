using Facets.Core.Wallets.DTOs;
using Facets.Core.Wallets.Interfaces;
using Facets.SharedKernal.Exceptions;
using Facets.SharedKernal.Responses;
using Microsoft.Extensions.Options;

namespace Facets.Core.Wallets.Services;

/// <summary>
/// Disabled stub wallet pass service (A3). Returns a not-configured (NotFound) result whenever the
/// corresponding feature flag is off, which is the default. The real signing/issuing logic replaces
/// this class without touching callers or endpoints.
/// </summary>
internal sealed class WalletPassService : IWalletPassService
{
    private readonly WalletConfig _config;

    public WalletPassService(IOptions<WalletConfig> config)
    {
        _config = config.Value;
    }

    public Task<ResponseResult<WalletPassDto>> GenerateAppleWalletPass(Guid registrationId, CancellationToken token)
    {
        if (_config.AppleEnabled is false)
            return Task.FromResult<ResponseResult<WalletPassDto>>(new(new NotFoundException(nameof(registrationId), "Apple Wallet pass", registrationId)));

        // Not yet implemented even when the flag is on: no signing material is wired up.
        return Task.FromResult<ResponseResult<WalletPassDto>>(new(new OperationFailedException("Apple Wallet", "Apple Wallet pass generation is not configured")));
    }

    public Task<ResponseResult<WalletPassDto>> GenerateGoogleWalletPass(Guid registrationId, CancellationToken token)
    {
        if (_config.GoogleEnabled is false)
            return Task.FromResult<ResponseResult<WalletPassDto>>(new(new NotFoundException(nameof(registrationId), "Google Wallet pass", registrationId)));

        return Task.FromResult<ResponseResult<WalletPassDto>>(new(new OperationFailedException("Google Wallet", "Google Wallet pass generation is not configured")));
    }
}
