using Facets.Core.Common;
using Facets.Core.Common.Dtos;
using Facets.Core.Common.Interfaces;
using Facets.Core.Security.Dtos;
using Facets.Core.Security.Interfaces;
using Facets.Core.Visitors.Interfaces;
using Facets.Core.Visitors.Specs;
using Facets.SharedKernal.Models;
using Facets.SharedKernal.Exceptions;
using Facets.SharedKernal.Helpers;
using Facets.SharedKernal.Responses;
using Microsoft.Extensions.Options;
using System.Text.RegularExpressions;
using static Facets.SharedKernal.AppEnums;

namespace Facets.Core.Security.Services;

internal sealed class OTPStore : IOTPStore
{
    private readonly IOTPService _otpService;
    private readonly ISMSService _smsService;
    private readonly IUnitOfWork _uow;
    private readonly ITokenBuilder _tokenBuilder;
    private readonly IEmailService _emailService;
    private readonly PassOtpConfig _passOtpConfig;
    private readonly IHostEnvironmentInfo _hostEnv;
    private readonly IOTPRepository _otpRepository;
    private readonly IVisitorRepository _visitorRepository;

    public OTPStore(IOTPService otpService, ISMSService smsService, IUnitOfWork uow, ITokenBuilder tokenBuilder, IEmailService emailService, IOptions<PassOtpConfig> passOtpConfig, IHostEnvironmentInfo hostEnv, IOTPRepository otpRepository, IVisitorRepository visitorRepository)
    {
        _otpService = otpService;
        _smsService = smsService;
        _uow = uow;
        _tokenBuilder = tokenBuilder;
        _emailService = emailService;
        _passOtpConfig = passOtpConfig.Value;
        _hostEnv = hostEnv;
        _otpRepository = otpRepository;
        _visitorRepository = visitorRepository;
    }

    public async Task<ResponseResult<string>> GenerateContactOTP(GenerateContactOTPDto model, CancellationToken cancellationToken)
    {
        string mobile = (model.MobileNumber ?? string.Empty).Trim();

        if (string.IsNullOrWhiteSpace(mobile))
            return new(new OperationFailedException("Contact OTP", "Mobile number is required"));

        // The API is the rule: a value the registration form would refuse must not trigger an SMS or an email either.
        var mobileCheck = ContactValidation.ValidateMobile(mobile);

        if (mobileCheck.IsValid is false)
            return new(new OperationFailedException("Mobile number", mobileCheck.Error!));

        bool isSriLankanNumber = MobileNumberHelper.IsSriLankaNumber(mobile);

        string? email = model.Email?.Trim();

        if (string.IsNullOrWhiteSpace(email) is false && ContactValidation.IsValidEmail(email) is false)
            return new(new OperationFailedException("Email", "Enter a valid email address, for example name@example.com"));

        if (isSriLankanNumber is false && string.IsNullOrWhiteSpace(email))
            return new(new OperationFailedException("Contact OTP", "Email address is required for non Sri Lankan numbers"));

        // A Sri Lankan number gets an SMS, so only the owner of the SIM sees the code. Any other number gets an
        // email, and that email must not be one the caller can simply choose: when this number already belongs to
        // a visitor the code goes to the email on record, otherwise anyone could "verify" someone else's number
        // to their own inbox and then act as that visitor.
        string? emailOnRecord = null;

        if (isSriLankanNumber is false)
        {
            var owner = await FindOwnerContact(mobile, cancellationToken);

            if (owner is not null)
            {
                if (ContactValidation.IsValidEmail(owner.Email) is false)
                    return new(new OperationFailedException("Contact OTP", "This number is already registered. Please contact the help desk to update your details."));

                emailOnRecord = owner.Email!.Trim();
            }
        }

        string sendTo = isSriLankanNumber ? mobile : emailOnRecord ?? email!;

        bool devBypassActive = _hostEnv.IsDevelopment && _passOtpConfig.DevBypassEnabled;

        if (devBypassActive)
        {
            // Skip sending any SMS/email, but still create a consistent OTP row using the dev bypass code.
            Entities.OTPQueue bypassOtp = new(_passOtpConfig.DevBypassCode, OTPType.NewVisitorContactVerification, mobile, sendTo);
            _otpRepository.Add(bypassOtp);

            await _uow.SaveChangesAsync(cancellationToken);

            return new(MaskSendTo(isSriLankanNumber, sendTo));
        }

        var otpResponse = await _otpService.GenerateOTP(OTPType.NewVisitorContactVerification, mobile, sendTo);

        // Say why: for example "too many codes were requested, wait a few minutes".
        if (otpResponse.Success is false) return new(otpResponse.Errors);

        if (isSriLankanNumber)
        {
            await _smsService.SendSMSByQueue(SMSMessage.BuildOTPMessage(mobile, otpResponse.Data!.Code));
        }
        else
        {
            string template = await _emailService.GetEmailTemplate("OTPEmailTemplate.html");

            await _emailService.SendEmailByQueue(EmailBuilder.BuildOTP(sendTo, otpResponse.Data!.Code, template));
        }

        await _uow.SaveChangesAsync(cancellationToken);

        return new(MaskSendTo(isSriLankanNumber, sendTo));
    }

    // The caller is told where the code went, but never the full address or number.
    private static string MaskSendTo(bool isSms, string sendTo) =>
        isSms ? new string('X', Math.Max(0, sendTo.Length - 3)) + sendTo[^3..] : ContactValidation.MaskEmail(sendTo);

    private async Task<VisitorContactDto?> FindOwnerContact(string mobile, CancellationToken cancellationToken)
    {
        string digits = new(mobile.Where(char.IsAsciiDigit).ToArray());

        string suffix = digits.Length > 7 ? digits[^7..] : digits;

        var (candidates, _) = await _visitorRepository.GetProjectedListBySpec(new Paginator { PageSize = 100 }, new VisitorContactByMobileSuffixSpec(suffix), cancellationToken);

        return candidates.FirstOrDefault(c => ContactValidation.SameMobile(c.MobileNumber, mobile));
    }

    public async Task<ResponseResult<PublicUserAuthenticatedDto>> VerifyContactOTP(VerifyContactOTPDto model, CancellationToken cancellationToken)
    {
        string mobile = (model.MobileNumber ?? string.Empty).Trim();

        if (string.IsNullOrWhiteSpace(mobile))
            return new(new OperationFailedException("Contact OTP verification", "Mobile number is required"));

        bool devBypassActive = _hostEnv.IsDevelopment && _passOtpConfig.DevBypassEnabled;

        if (devBypassActive && model.Code == _passOtpConfig.DevBypassCode)
        {
            string bypassToken = _tokenBuilder.GenerateVerifiedContactJwtToken(mobile);

            await _uow.SaveChangesAsync(cancellationToken);

            return new(new PublicUserAuthenticatedDto(bypassToken));
        }

        var otpResponse = await _otpService.VerifyOTP(mobile, model.Code, OTPType.NewVisitorContactVerification);

        if (otpResponse.Success is false) return new(otpResponse.Errors);

        string token = _tokenBuilder.GenerateVerifiedContactJwtToken(mobile);

        await _uow.SaveChangesAsync(cancellationToken);

        return new(new PublicUserAuthenticatedDto(token));
    }
}
