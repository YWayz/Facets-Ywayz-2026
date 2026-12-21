using Facets.Core.Security.Dtos;
using Facets.Core.Security.Entities;
using Facets.Core.Security.Interfaces;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using static Facets.SharedKernal.AppEnums;

namespace Facets.Core.Security.Services;

public sealed class PassTokenService : IPassTokenService
{
    private readonly PassTokenConfig _config;
    private readonly IPassTokenRepository _passTokenRepository;

    public PassTokenService(IOptions<PassTokenConfig> config, IPassTokenRepository passTokenRepository)
    {
        _config = config.Value;
        _passTokenRepository = passTokenRepository;
    }

    public string IssuePassToken(PassTokenPayload payload)
    {
        string jti = Guid.NewGuid().ToString();

        string scheduleIds = string.Join(",", payload.ScheduleIds);

        var claims = new List<Claim>
        {
            new Claim("rid", payload.RegistrationId.ToString()),
            new Claim("vid", payload.VisitorId.ToString()),
            new Claim("eid", payload.EventId.ToString()),
            new Claim("sid", scheduleIds),
            new Claim("cat", payload.Category),
            new Claim(JwtRegisteredClaimNames.Jti, jti),
        };

        var key = Encoding.UTF8.GetBytes(_config.SigningKey);

        var jwt = new JwtSecurityToken
        (
            issuer: _config.Issuer,
            audience: _config.Audience,
            claims: claims,
            expires: payload.ExpiresAt.UtcDateTime,
            signingCredentials: new SigningCredentials(new SymmetricSecurityKey(key), SecurityAlgorithms.HmacSha256)
        );

        PassToken passToken = new(jti, payload.RegistrationId, payload.EventId, payload.ExpiresAt);

        _passTokenRepository.Add(passToken);

        return new JwtSecurityTokenHandler().WriteToken(jwt);
    }

    public async Task<PassTokenValidationResult> ValidatePassToken(string token, CancellationToken token2)
    {
        var handler = new JwtSecurityTokenHandler();

        var validationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuer = _config.Issuer,
            ValidateAudience = true,
            ValidAudience = _config.Audience,
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(_config.SigningKey)),
            ValidateLifetime = true,
            ClockSkew = TimeSpan.Zero
        };

        ClaimsPrincipal principal;

        try
        {
            principal = handler.ValidateToken(token, validationParameters, out _);
        }
        catch (SecurityTokenExpiredException)
        {
            return PassTokenValidationResult.Fail(PassVerificationStatus.Expired);
        }
        catch (Exception)
        {
            return PassTokenValidationResult.Fail(PassVerificationStatus.Tampered);
        }

        string? jti = principal.FindFirst(JwtRegisteredClaimNames.Jti)?.Value;

        if (!string.IsNullOrEmpty(jti) && await _passTokenRepository.IsRevoked(jti))
            return PassTokenValidationResult.Fail(PassVerificationStatus.Revoked);

        Guid.TryParse(principal.FindFirst("rid")?.Value, out Guid registrationId);
        Guid.TryParse(principal.FindFirst("vid")?.Value, out Guid visitorId);
        Guid.TryParse(principal.FindFirst("eid")?.Value, out Guid eventId);

        var scheduleIds = ParseScheduleIds(principal.FindFirst("sid")?.Value);

        return new PassTokenValidationResult(PassVerificationStatus.Valid, registrationId, visitorId, eventId, scheduleIds, jti);
    }

    private static IReadOnlyList<Guid> ParseScheduleIds(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return Array.Empty<Guid>();

        var ids = new List<Guid>();

        foreach (var part in value.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
        {
            if (Guid.TryParse(part, out Guid id)) ids.Add(id);
        }

        return ids;
    }
}
