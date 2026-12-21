using Facets.Core.Common;
using Facets.Core.Common.ValueObjects;
using Facets.Core.Common.Validators;
using Facets.Core.Events.Interfaces;
using Facets.Core.Lookups.Interfaces;
using Facets.Core.Participants.DTOs;
using Facets.Core.Participants.Entities;
using Facets.Core.Participants.Interfaces;
using Facets.Core.Participants.Specs;
using Facets.Core.Passes;
using Facets.Core.Passes.Interfaces;
using Facets.Core.Payments.DTOs;
using Facets.Core.Payments.Entities;
using Facets.Core.Payments.Interfaces;
using Facets.Core.Payments.Specs;
using Facets.Core.Security.Dtos;
using Facets.Core.Security.Interfaces;
using Facets.Core.Visitors.DTOs;
using Facets.Core.Visitors.Interfaces;
using Facets.SharedKernal;
using Facets.SharedKernal.Exceptions;
using Facets.SharedKernal.Helpers;
using Facets.SharedKernal.Interfaces;
using Facets.SharedKernal.Responses;
using static Facets.SharedKernal.AppEnums;

namespace Facets.Core.Participants.Services;

internal sealed class RegistrationCheckoutService : IRegistrationCheckoutService
{
    private readonly ILoggedInUserService _loggedInUser;
    private readonly IApplicationContext _applicationContext;
    private readonly IVisitorStore _visitorStore;
    private readonly IVisitorService _visitorService;
    private readonly IVisitorRegistrationStore _visitorRegistrationStore;
    private readonly IVisitorRegistrationRepository _visitorRegistrationRepository;
    private readonly IInvoiceStore _invoiceStore;
    private readonly IInvoiceRepository _invoiceRepository;
    private readonly IPaymentGateway _paymentGateway;
    private readonly ICheckoutFinalisationService _checkoutFinalisationService;
    private readonly IEventService _eventService;
    private readonly IPublicPavilionService _publicPavilionService;
    private readonly IPayAtEventNotifier _payAtEventNotifier;
    private readonly PublicSiteConfig _publicSiteConfig;
    private readonly IPassCategoryService _passCategoryService;
    private readonly ILookupRepository _lookupRepository;

    public RegistrationCheckoutService(ILoggedInUserService loggedInUser,
                                       IApplicationContext applicationContext,
                                       IVisitorStore visitorStore,
                                       IVisitorService visitorService,
                                       IVisitorRegistrationStore visitorRegistrationStore,
                                       IVisitorRegistrationRepository visitorRegistrationRepository,
                                       IInvoiceStore invoiceStore,
                                       IInvoiceRepository invoiceRepository,
                                       IPaymentGateway paymentGateway,
                                       ICheckoutFinalisationService checkoutFinalisationService,
                                       IEventService eventService,
                                       IPublicPavilionService publicPavilionService,
                                       IPayAtEventNotifier payAtEventNotifier,
                                       Microsoft.Extensions.Options.IOptions<PublicSiteConfig> publicSiteConfig,
                                       IPassCategoryService passCategoryService,
                                       ILookupRepository lookupRepository)
    {
        _lookupRepository = lookupRepository;
        _passCategoryService = passCategoryService;
        _loggedInUser = loggedInUser;
        _applicationContext = applicationContext;
        _visitorStore = visitorStore;
        _visitorService = visitorService;
        _visitorRegistrationStore = visitorRegistrationStore;
        _visitorRegistrationRepository = visitorRegistrationRepository;
        _invoiceStore = invoiceStore;
        _invoiceRepository = invoiceRepository;
        _paymentGateway = paymentGateway;
        _checkoutFinalisationService = checkoutFinalisationService;
        _eventService = eventService;
        _publicPavilionService = publicPavilionService;
        _payAtEventNotifier = payAtEventNotifier;
        _publicSiteConfig = publicSiteConfig.Value;
    }

    public async Task<ResponseResult> CheckIdentityRecords(CheckIdentityDto model, CancellationToken token)
    {
        if (SameMobile(model.VerifiedMobileNumber, model.MobileNumber) is false)
            return new(new OperationFailedException("Visitor", "The mobile number must be the one that was verified with the OTP"));

        string? identityProblem = CheckIdentityNumber(model.VisitorIdentityType, model.NICNumber, model.PassportNumber);

        if (identityProblem is not null) return new(new OperationFailedException("Identity", identityProblem));

        var categoryType = await _passCategoryService.GetPassCategoryType(_loggedInUser.FacetsEventId, model.PassCategoryId, token);

        if (PublicPassCategoryRules.IsOpenToPublic(categoryType) is false)
            return new(new OperationFailedException("PassCategoryId", "This pass type is not available for online registration"));

        string identityNumber = model.NICNumber ?? model.PassportNumber ?? string.Empty;

        var existingVisitor = await _visitorStore.SearchVisitor(identityNumber, token);

        var recordProblem = CheckVisitorRecords(existingVisitor, model.MobileNumber, categoryType);

        return recordProblem is null ? new() : new(recordProblem);
    }

    // The rules about who an ID number may be registered to. Used by the early identity check and by the checkout, so they always agree.
    private static OperationFailedException? CheckVisitorRecords(ResponseResult<VisitorSearchDto> existingVisitor, string? mobileNumber, PassCategoryType categoryType)
    {
        // A blacklisted visitor cannot register (the old online form refused them at the first step).
        if (existingVisitor is { Success: true, Data.VisitorStatus: VisitorStatus.BlackListed })
            return new("Visitor", "This visitor cannot be registered. Please contact the help desk.");

        // The member pass is complimentary: it needs a real association membership for this ID.
        if (PublicPassCategoryRules.RequiresAssocifyMembership(categoryType)
            && existingVisitor is not { Success: true, Data.IsAssocifyMember: true })
            return new("PassCategoryId", "The member pass is only for registered association members");

        if (existingVisitor is { Success: true, Data: { IsRegisteredToFacets: true, VisitorId: not null } found }
            && SameMobile(found.MobileNumber, mobileNumber) is false)
            return new("Visitor", "This ID is already registered with a different mobile number. Please contact the help desk.");

        return null;
    }

    public async Task<ResponseResult<CheckoutCreatedDto>> CreatePendingCheckout(CreatePendingCheckoutDto model, CancellationToken token)
    {
        // 0. The contact OTP proves ownership of ONE mobile number. The visitor being registered must use
        //    that same number, otherwise the OTP step proves nothing about this registration.
        if (SameMobile(model.VerifiedMobileNumber, model.MobileNumber) is false)
            return new(new OperationFailedException("Visitor", "The mobile number must be the one that was verified with the OTP"));

        // 0. (a) Names: real, readable names only (the form checks the same).
        string? nameProblem = CheckName(model.FirstName, "First name") ?? CheckName(model.LastName, "Last name");

        if (nameProblem is not null) return new(new OperationFailedException("Name", nameProblem));

        // 0. (b) The API is the rule for what a mobile number / email / NIC looks like; the form checks the same things.
        string? countryIso = (await _lookupRepository.GetCountries(token)).FirstOrDefault(c => c.Id == model.CountryId)?.Code;

        if (countryIso is null) return new(new OperationFailedException("CountryId", "Select a country"));

        var mobileCheck = ContactValidation.ValidateMobile(model.MobileNumber, countryIso);

        if (mobileCheck.IsValid is false) return new(new OperationFailedException("MobileNumber", mobileCheck.Error!));

        if (string.IsNullOrWhiteSpace(model.Email) is false && ContactValidation.IsValidEmail(model.Email) is false)
            return new(new OperationFailedException("Email", "Enter a valid email address, for example name@example.com"));

        // Online registration is only open between the registration start and end dates set on the event.
        string? windowProblem = await CheckRegistrationWindow(_loggedInUser.FacetsEventId, token);

        if (windowProblem is not null) return new(new OperationFailedException("Event", windowProblem));

        // The days chosen must be days of this event that have not passed.
        string? dayProblem = await CheckSelectedDays(model.EventDateIDs, _loggedInUser.FacetsEventId, token);

        if (dayProblem is not null) return new(new OperationFailedException("EventDateIDs", dayProblem));

        string identityNumber = model.NICNumber ?? model.PassportNumber ?? string.Empty;

        // 0a. Identity: a real NIC/passport number and both documents. The form checks this too, but a crafted
        //     request must not skip it.
        string? identityProblem = CheckIdentity(model);

        if (identityProblem is not null) return new(new OperationFailedException("Identity", identityProblem));

        // 0b. Only visitor pass types can be bought/claimed here. Staff categories (organizer, security,
        //     exhibitor, sponsor ...) are complimentary and issued by staff; a crafted request must not get one.
        var categoryType = await _passCategoryService.GetPassCategoryType(_loggedInUser.FacetsEventId, model.PassCategoryId, token);

        if (PublicPassCategoryRules.IsOpenToPublic(categoryType) is false)
            return new(new OperationFailedException("PassCategoryId", "This pass type is not available for online registration"));

        // 0b1. The Foreign - Buyer pass is for visitors from outside Sri Lanka (the form does not offer Sri Lanka for it; a crafted request is refused here).
        string? countryProblem = PublicPassCategoryRules.CountryProblem(categoryType, countryIso);

        if (countryProblem is not null) return new(new OperationFailedException("CountryId", countryProblem));

        // 0b2. "Pay at Event" (pay at the counter): only when the event allows it, and never for the free passes (buyer, member), which have nothing to pay.
        if (model.PayAtEvent)
        {
            var payLaterResponse = await _eventService.IsEventMarkedAsPayLaterForOnlineRegistration(_loggedInUser.FacetsEventId, token);

            if (payLaterResponse is not { Success: true, Data: true })
                return new(new OperationFailedException("PayAtEvent", "Pay at Event is not available for this event. Please pay online."));

            if (categoryType is PassCategoryType.ForeignBuyer or PassCategoryType.AssocifyMember)
                return new(new OperationFailedException("PayAtEvent", "This pass is free: there is nothing to pay at the event."));
        }

        // 0b3. Pavilion sessions (when the event has pavilions): each must be on offer to this pass type, have a seat and fall on a registered day.
        if (model.PavilionSessionIDs is { Count: > 0 })
        {
            var pavilionCheck = await _publicPavilionService.PriceSelection(_loggedInUser.FacetsEventId, model.PassCategoryId, model.PavilionSessionIDs, model.EventDateIDs, token);

            if (pavilionCheck.Success is false) return new(pavilionCheck.Errors);
        }

        // 0c. The pictures must be real, reasonably sized JPG/PNG files. Checked before anything is created, so a
        //     bad file never leaves a half-registered visitor behind.
        foreach (var upload in model.Files ?? new())
        {
            string? fileProblem = ImageUploadRules.Check(upload.Value);

            if (fileProblem is not null) return new(new OperationFailedException("Files", fileProblem));
        }

        // 1. Find or create the visitor. A visitor that already exists for this NIC/passport (a returning
        //    visitor, or a half-created one left by an earlier failed checkout) is reused - but only when its
        //    stored mobile is the one just verified by OTP, so nobody can attach themselves to someone else's ID.
        var visitorId = Guid.Empty;

        var existingVisitor = await _visitorStore.SearchVisitor(identityNumber, token);

        var recordProblem = CheckVisitorRecords(existingVisitor, model.MobileNumber, categoryType);

        if (recordProblem is not null) return new(recordProblem);

        if (existingVisitor is { Success: true, Data: { IsRegisteredToFacets: true, VisitorId: not null } found })
        {
            visitorId = found.VisitorId!.Value;
        }
        else
        {
            var visitorResponse = await _visitorStore.Register(MapToRegisterVisitorDto(model), registerOnline: true, token);

            if (visitorResponse.Success is false) return new(visitorResponse.Errors);

            visitorId = visitorResponse.Data!.Id;
        }

        // 1b. An online visitor is flagged "OTP required, not verified". The contact OTP (checked above) is the
        //     verification for this flow, so record it - otherwise the registration below always refuses
        //     the visitor with "OTP verification requried". "Not required" / "already verified" are harmless.
        await _visitorService.UpdateOTPVerificationStatus(identityNumber, token);

        await _visitorRegistrationRepository.SaveChangesAsync(token);

        // 2. Persist the uploaded identity documents via the existing document-upload service.
        if (model.Files is { Count: > 0 })
        {
            var documentsResponse = await _visitorService.AddDocumentsToExistingVisitor(visitorId, model.Files, token);

            if (documentsResponse.Success is false) return new(documentsResponse.Errors);
        }

        // 3. Create the event registration - or pick up the one an earlier attempt left behind. There can be only
        //    one live registration per (event, visitor), and Pending/Abandoned ones are hidden by a query filter.
        Guid registrationId;

        var existingRegistration = await _visitorRegistrationRepository
                                         .GetProjectedRegistrationBySpec(new CheckoutExistingRegistrationSpec(_loggedInUser.FacetsEventId, visitorId), token);

        if (existingRegistration is null)
        {
            //    It is created Confirmed by default; it is flipped to Pending below (only when a payment
            //    is required) AFTER the invoice is built, so the invoice-create lookup can still see it.
            //    When the client supplied no explicit day selection, default to the whole event (all of
            //    its event-date ids) so the registration still gets attendance schedules → a valid pass.
            var eventDateIds = await ResolveEventDateIds(model.EventDateIDs, _loggedInUser.FacetsEventId, token);

            var registrationResponse = await _visitorRegistrationStore
                                             .RegisterOnlineVisitorToEvent(MapToOnlineRegistrationDto(model, visitorId, eventDateIds), token);

            if (registrationResponse.Success is false) return new(registrationResponse.Errors);

            registrationId = registrationResponse.Data!.Id;

            // Pay at Event: the registration stays Confirmed and has NO invoice; the counter creates the invoice when it takes the payment,
            // which then sends the email/SMS with the pass (the same as the old online flow's "Pay at Event").
            if (model.PayAtEvent)
            {
                await _payAtEventNotifier.Send(model, visitorId, token);

                return new(new CheckoutCreatedDto(registrationId, visitorId, Guid.Empty, 0m, RequiresPayment: false, PayAtEvent: true));
            }
        }
        else
        {
            if (existingRegistration.Status is RegistrationStatus.Confirmed)
                return new(new OperationFailedException("Registration", "This visitor is already registered for this event."));

            if (existingRegistration.PassCategoryId != model.PassCategoryId)
                return new(new OperationFailedException("Registration", "An earlier registration for a different pass type is still unfinished. Please try again in 30 minutes or contact the help desk."));

            registrationId = existingRegistration.Id;

            var existingInvoice = await _invoiceRepository.GetProjectedInvoiceBySpec(new CheckoutExistingInvoiceSpec(registrationId), token);

            if (existingInvoice is { PaymentStatus: PaymentStatus.Paid or PaymentStatus.Free })
                return new(new OperationFailedException("Registration", "Your payment is already being processed. Please check your email for the pass."));

            var pending = await _visitorRegistrationRepository
                                .GetRegistrationBySpec(new CheckoutRegistrationEntitySpec(registrationId), token, asTracking: true);

            if (pending is null) return new(new NotFoundException(nameof(registrationId), "Registration", registrationId));

            if (model.PayAtEvent)
            {
                // An earlier online attempt left an unpaid invoice: the counter cannot take payment against it, so it must be finished online.
                if (existingInvoice is not null)
                    return new(new OperationFailedException("Registration", "You started an online payment earlier. Please finish paying online, or try again in 30 minutes to choose Pay at Event."));

                pending.Confirm();

                await _visitorRegistrationRepository.SaveChangesAsync(token);

                await _payAtEventNotifier.Send(model, visitorId, token);

                return new(new CheckoutCreatedDto(registrationId, visitorId, Guid.Empty, 0m, RequiresPayment: false, PayAtEvent: true));
            }

            if (existingInvoice is not null)
            {
                // Same pass type and an unpaid invoice: resume it (put it back to Pending if the cleanup timer abandoned it).
                pending.SetPending();

                await _visitorRegistrationRepository.SaveChangesAsync(token);

                return new(new CheckoutCreatedDto(registrationId, visitorId, existingInvoice.Id, existingInvoice.TotalAmount, RequiresPayment: true));
            }

            // No invoice yet: make the registration visible again so the invoice can be built below
            // (it is flipped back to Pending afterwards, exactly like a fresh checkout).
            pending.Confirm();

            await _visitorRegistrationRepository.SaveChangesAsync(token);
        }

        // 4-6. The registration now exists as Confirmed (it must be, for the invoice lookup). If anything below
        //      fails, put it back to hidden/Pending so the visitor is not left "registered" without paying
        //      (that would block them with "already registered"). The retry path above resumes it.
        ResponseResult<CheckoutCreatedDto> result;

        try
        {
            result = await CreateInvoiceAndFinish(visitorId, registrationId, token);
        }
        catch
        {
            await HideUnpaidRegistration(registrationId, token);
            throw;
        }

        if (result.Success is false) await HideUnpaidRegistration(registrationId, token);

        return result;
    }

    private async Task<ResponseResult<CheckoutCreatedDto>> CreateInvoiceAndFinish(Guid visitorId, Guid registrationId, CancellationToken token)
    {
        // 4. Build the invoice via the existing online invoice-create path.
        CreateInvoiceDto createInvoice = new(VisitorRegistrationId: registrationId,
                                             VisitorId: visitorId,
                                             EventId: _loggedInUser.FacetsEventId,
                                             RegistrationCounterId: null,
                                             IsOnlinePayment: true,
                                             InvoicedOnSite: false);

        var invoiceResponse = await _invoiceStore.CreateInvoice(createInvoice, token);

        if (invoiceResponse.Success is false) return new(invoiceResponse.Errors);

        var invoice = invoiceResponse.Data!;
        var invoiceId = invoice.Id;
        var amount = invoice.TotalAmount;

        await _invoiceRepository.SaveChangesAsync(token);

        // 5. ZERO-FEE FAST PATH: free invoice → finalise immediately (confirm + issue pass token).
        if (invoice.PaymentStatus is PaymentStatus.Free)
        {
            var finaliseResponse = await FinaliseInternal(invoiceId, gatewayReference: null, token);

            if (finaliseResponse.Success is false) return new(finaliseResponse.Errors);

            return new(new CheckoutCreatedDto(registrationId, visitorId, invoiceId, amount, RequiresPayment: false));
        }

        // 6. PAID PATH: mark the registration Pending (hidden until payment completes) and return.
        var registration = await _visitorRegistrationRepository.FindById(registrationId);

        if (registration is null) return new(new NotFoundException(nameof(registrationId), "Registration", registrationId));

        registration.SetPending();

        await _visitorRegistrationRepository.SaveChangesAsync(token);

        return new(new CheckoutCreatedDto(registrationId, visitorId, invoiceId, amount, RequiresPayment: true));
    }

    // Best effort: never throws, so it cannot mask the original failure.
    private async Task HideUnpaidRegistration(Guid registrationId, CancellationToken token)
    {
        try
        {
            var registration = await _visitorRegistrationRepository
                                     .GetRegistrationBySpec(new CheckoutRegistrationEntitySpec(registrationId), token, asTracking: true);

            if (registration is { Status: RegistrationStatus.Confirmed, PassToken: null })
            {
                registration.SetPending();

                await _visitorRegistrationRepository.SaveChangesAsync(token);
            }
        }
        catch
        {
            // The 30-minute cleanup and the retry path handle anything left behind.
        }
    }

    public async Task<ResponseResult<PaymentGatewayRedirect>> InitiatePayment(Guid invoiceId, CancellationToken token)
    {
        var invoiceContext = await _invoiceRepository.GetProjectedInvoiceBySpec(new CheckoutInvoiceContextSpec(invoiceId, CurrentEventOrNull()), token);

        if (invoiceContext is null) return new(new NotFoundException(nameof(invoiceId), "Invoice", invoiceId));

        if (invoiceContext.PaymentStatus is PaymentStatus.Paid or PaymentStatus.Free)
            return new(new OperationFailedException("Invoice", "Invoice does not require an online payment"));

        PaymentGatewayContext context = new(InvoiceId: invoiceContext.InvoiceId,
                                            Amount: invoiceContext.TotalAmount,
                                            Currency: AppConstants.OnePay.ApplicableCurrency,
                                            Reference: invoiceContext.ReferenceNumber,
                                            CustomerFirstName: invoiceContext.FirstName,
                                            CustomerLastName: invoiceContext.LastName,
                                            CustomerPhoneNumber: invoiceContext.MobileNumber,
                                            CustomerEmail: invoiceContext.Email,
                                            ReturnUrl: BuildSuccessReturnUrl(invoiceId));

        return await _paymentGateway.RequestPayment(context, token);
    }

    public async Task<ResponseResult<CheckoutStatusDto>> GetCheckoutStatus(Guid invoiceId, CancellationToken token)
    {
        var status = await _invoiceRepository.GetProjectedInvoiceBySpec(new CheckoutStatusSpec(invoiceId, CurrentEventOrNull()), token);

        if (status is null) return new(new NotFoundException(nameof(invoiceId), "Invoice", invoiceId));

        return new(status);
    }

    public async Task<ResponseResult> FinaliseFromCallback(GatewayCallbackDto model, CancellationToken token)
    {
        // A declined/failed payment is acknowledged but not finalised; the registration stays Pending
        // and is swept up by the cleanup timer. Never confirm without a Paid/Free invoice.
        if (model.Success is false) return new();

        return await FinaliseInternal(model.InvoiceId, model.GatewayReference, token);
    }

    /// <summary>
    /// Idempotent finaliser keyed on the invoice. Used by both the gateway callback and the zero-fee
    /// fast path. Delegates to the shared <see cref="ICheckoutFinalisationService"/> (the A2 online
    /// payment is a Card, online payment); a repeat call is a no-op once the invoice is Paid or the
    /// pass token has been issued.
    /// </summary>
    private Task<ResponseResult> FinaliseInternal(Guid invoiceId, string? gatewayReference, CancellationToken token)
    {
        return _checkoutFinalisationService.Finalise(new CheckoutFinalisationContext(InvoiceId: invoiceId,
                                                                                     PaymentMethod: PaymentMethod.Card,
                                                                                     IsOnlinePayment: true,
                                                                                     PaymentReference: gatewayReference,
                                                                                     LastFourDigitsOfCard: "n/a"),
                                                     token);
    }

    // The event named by the request (x-facets-event-id), or null when the request names none.
    private Guid? CurrentEventOrNull() => _loggedInUser.FacetsEventId == Guid.Empty ? null : _loggedInUser.FacetsEventId;

    private string BuildSuccessReturnUrl(Guid invoiceId)
    {
        // The visitor must come back to the SAME address they registered on: the page that shows the pass reads the registration, the event and the
        // public sign-in from that address's browser storage. The API's own address (facets-uat.azurewebsites.net) is a different site address
        // from the public domain, so the configured public address is used when there is one.
        string configured = (_publicSiteConfig.BaseUrl ?? string.Empty).Trim().TrimEnd('/');

        string feBase = string.IsNullOrWhiteSpace(configured) ? _applicationContext.FEUrl.TrimEnd('/') : configured;

        return $"{feBase}/registration/payment-success?invoiceId={invoiceId}";
    }

    // Compares mobile numbers by digits only (ignores '+', spaces, dashes).
    // Sri Lankan NIC: old format (9 digits + V/X) or new format (12 digits). Passport: letters/digits.
    private static readonly System.Text.RegularExpressions.Regex NicFormat = new(@"^(\d{9}[vVxX]|\d{12})$",System.Text.RegularExpressions.RegexOptions.Compiled);
    private static readonly System.Text.RegularExpressions.Regex PassportFormat = new(@"^[A-Za-z0-9]{5,15}$", System.Text.RegularExpressions.RegexOptions.Compiled);

    private static string? CheckIdentityNumber(VisitorIdentityType identityType, string? nicNumber, string? passportNumber)
    {
        if (identityType is VisitorIdentityType.NIC)
        {
            if (ContactValidation.IsValidSriLankanNic(nicNumber, out var nicProblem) is false)
                return nicProblem;
        }
        else if (identityType is VisitorIdentityType.Passport)
        {
            if (PassportFormat.IsMatch((passportNumber ?? string.Empty).Trim()) is false)
                return "Enter a valid passport number (letters and digits only)";
        }
        else
        {
            return "Select an identity type";
        }

        return null;
    }

    private static string? CheckIdentity(CreatePendingCheckoutDto model)
    {
        string? numberProblem = CheckIdentityNumber(model.VisitorIdentityType, model.NICNumber, model.PassportNumber);

        if (numberProblem is not null) return numberProblem;

        bool hasSelfie = model.Files.Any(f => f.Key is AttachmentType.ProfileImage && f.Value is { Length: > 0 });
        bool hasIdDocument = model.Files.Any(f => f.Key is AttachmentType.NIC or AttachmentType.OtherAttachment && f.Value is { Length: > 0 });

        if (hasSelfie is false) return "A selfie photo is required";

        if (hasIdDocument is false) return "A photo of your ID document is required";

        return null;
    }

    private static string? CheckName(string? value, string label)
    {
        string name = (value ?? string.Empty).Trim();

        if (name.Length == 0) return $"{label} is required";

        if (name.Length < 2) return $"{label} must have at least 2 characters";

        if (name.Length > 100) return $"{label} must have at most 100 characters";

        if (name.Any(char.IsLetter) is false) return $"{label} must contain letters";

        if (name.Any(c => c is '<' or '>' || char.IsControl(c))) return $"{label} contains characters that are not allowed";

        return null;
    }

    private static bool SameMobile(string? verified, string? submitted) => ContactValidation.SameMobile(verified, submitted);

    private static RegisterVisitorDto MapToRegisterVisitorDto(CreatePendingCheckoutDto model)
    {
        AddressValueObject? address = string.IsNullOrWhiteSpace(model.Address)
            ? null
            : new AddressValueObject { Address = model.Address };

        return new RegisterVisitorDto(model.VisitorIdentityType,
                                      model.NICNumber,
                                      model.PassportNumber,
                                      model.CountryId,
                                      model.FirstName,
                                      model.LastName,
                                      model.MobileNumber,
                                      model.CompanyName,
                                      model.Email,
                                      address);
    }

    private static VisitorOnlineEventRegistrationDto MapToOnlineRegistrationDto(CreatePendingCheckoutDto model, Guid visitorId, IEnumerable<Guid> eventDateIds)
    {
        return new VisitorOnlineEventRegistrationDto
        {
            VisitorId = visitorId,
            PassCategoryId = model.PassCategoryId,
            EventDateIDs = eventDateIds,
            PavilionSessionIDs = model.PavilionSessionIDs
        };
    }

    private async Task<string?> CheckRegistrationWindow(Guid eventId, CancellationToken token)
    {
        var eventResponse = await _eventService.GetEventById(eventId, token);

        if (eventResponse.Data is null) return "The event could not be found";

        var today = DateTimeOffset.UtcNow.Date;

        if (today < eventResponse.Data.VisitorRegistrationStartDate.Date) return "Online registration for this event has not opened yet";

        if (today > eventResponse.Data.VisitorRegistrationEndDate.Date) return "Online registration for this event has closed";

        return null;
    }

    // Additive default: when the client supplied explicit day selections they are used unchanged
    // (legacy behaviour). When none are supplied, resolve ALL of the event's event-date ids via the
    // existing IEventService.GetEventById accessor (EventDates = id→date) so the visitor is registered
    // for the whole event. Server-side only; no new endpoint.
    private async Task<string?> CheckSelectedDays(IEnumerable<Guid>? suppliedIds, Guid eventId, CancellationToken token)
    {
        var supplied = suppliedIds?.Distinct().ToList() ?? new List<Guid>();

        if (supplied.Count == 0) return null; // none chosen: the remaining days are used (see ResolveEventDateIds)

        var eventResponse = await _eventService.GetEventById(eventId, token);

        if (eventResponse.Data is null) return "The event could not be found";

        return Facets.Core.Events.EventDayDefaults.SelectionProblem(supplied, eventResponse.Data.EventDates);
    }

    private async Task<IEnumerable<Guid>> ResolveEventDateIds(IEnumerable<Guid>? suppliedIds, Guid eventId, CancellationToken token)
    {
        if (suppliedIds is not null && suppliedIds.Any()) return suppliedIds;

        var eventResponse = await _eventService.GetEventById(eventId, token);

        // Today and later only (see EventDayDefaults): someone registering on day 2 gets the remaining days.
        return eventResponse.Data is null
            ? Enumerable.Empty<Guid>()
            : Facets.Core.Events.EventDayDefaults.UpcomingDayIds(eventResponse.Data.EventDates);
    }
}
