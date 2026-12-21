using Facets.Core.Wallets.DTOs;
using Facets.SharedKernal.Responses;

namespace Facets.Core.Wallets.Interfaces;

/// <summary>
/// Mobile wallet pass generation (A3). Shipped as disabled stubs; real Apple (.pkpass) and Google
/// Wallet implementations drop in behind this abstraction, gated by <see cref="WalletConfig"/>.
/// </summary>
public interface IWalletPassService
{
    /// <summary>Builds an Apple Wallet (.pkpass) pass. Returns NotFound while Apple is disabled/unconfigured.</summary>
    Task<ResponseResult<WalletPassDto>> GenerateAppleWalletPass(Guid registrationId, CancellationToken token);

    /// <summary>Builds a Google Wallet save link. Returns NotFound while Google is disabled/unconfigured.</summary>
    Task<ResponseResult<WalletPassDto>> GenerateGoogleWalletPass(Guid registrationId, CancellationToken token);
}
