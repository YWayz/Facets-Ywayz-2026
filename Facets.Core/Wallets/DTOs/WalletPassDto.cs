namespace Facets.Core.Wallets.DTOs;

/// <summary>
/// Result of a wallet pass request (A3). An Apple pass is delivered as a downloadable
/// <c>.pkpass</c> file (<see cref="Content"/> + <see cref="ContentType"/> + <see cref="FileName"/>);
/// a Google pass is delivered as a "Save to Google Wallet" link (<see cref="SaveUrl"/>). Only the
/// fields relevant to the provider are populated once the real integration is live.
/// </summary>
public sealed record WalletPassDto(byte[]? Content, string? ContentType, string? FileName, string? SaveUrl);
