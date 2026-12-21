using Facets.Core.Common.ValueObjects;
using Facets.Core.Events.Interfaces;
using Facets.Core.Lookups.Interfaces;
using Facets.Core.Kiosks.DTOs;
using Facets.Core.Kiosks.Interfaces;
using Facets.Core.Kiosks.Specs;
using Facets.Core.Participants.DTOs;
using Facets.Core.Participants.Interfaces;
using Facets.Core.Participants.Specs;
using Facets.Core.Passes;
using Facets.Core.Passes.DTOs;
using Facets.Core.Passes.Interfaces;
using Facets.Core.Payments.DTOs;
using Facets.Core.Payments.Interfaces;
using Facets.Core.Visitors.DTOs;
using Facets.Core.Visitors.Interfaces;
using Facets.SharedKernal.Exceptions;
using Facets.SharedKernal.Helpers;
using Facets.SharedKernal.Responses;
using Microsoft.Extensions.Logging;
using static Facets.SharedKernal.AppEnums;

namespace Facets.Core.Kiosks.Services;

internal sealed class KioskRegistrationService : IKioskRegistrationService
{
    private readonly IVisitorStore _visitorStore;
    private readonly IVisitorService _visitorService;
    private readonly IVisitorRegistrationStore _visitorRegistrationStore;
    private readonly IVisitorRegistrationRepository _visitorRegistrationRepository;
    private readonly IInvoiceStore _invoiceStore;
    private readonly IInvoiceRepository _invoiceRepository;
    private readonly ICheckoutFinalisationService _checkoutFinalisationService;
    private readonly IKioskPaymentTerminal _kioskPaymentTerminal;
    private readonly IEventService _eventService;
    private readonly IPassDocumentService _passDocumentService;
    private readonly IPassCategoryService _passCategoryService;
    private readonly ILookupRepository _lookupRepository;
    private readonly ILogger<KioskRegistrationService> _logger;

    public KioskRegistrationService(IVisitorStore visitorStore,
                                    IVisitorService visitorService,
                                    IVisitorRegistrationStore visitorRegistrationStore,
                                    IVisitorRegistrationRepository visitorRegistrationRepository,
                                    IInvoiceStore invoiceStore,
                                    IInvoiceRepository invoiceRepository,
                                    ICheckoutFinalisationService checkoutFinalisationService,
                                    IKioskPaymentTerminal kioskPaymentTerminal,
                                    IEventService eventService,
                                    IPassDocumentService passDocumentService,
                                    IPassCategoryService passCategoryService,
                                    ILookupRepository lookupRepository,
                                    ILogger<KioskRegistrationService> logger)
    {
        _logger = logger;
        _lookupRepository = lookupRepository;
        _passCategoryService = passCategoryService;
        _visitorStore = visitorStore;
        _visitorService = visitorService;
        _visitorRegistrationStore = visitorRegistrationStore;
        _visitorRegistrationRepository = visitorRegistrationRepository;
        _invoiceStore = invoiceStore;
        _invoiceRepository = invoiceRepository;
        _checkoutFinalisationService = checkoutFinalisationService;
        _kioskPaymentTerminal = kioskPaymentTerminal;
        _eventService = eventService;
        _passDocumentService = passDocumentService;
    }

    public async Task<ResponseResult<KioskRegistrationCreatedDto>> CreateRegistration(KioskDeviceContext context,
                                                                                      KioskWalkInRegistrationDto model,
                                                                                      CancellationToken token)
    {
        string identityNumber = model.NICNumber ?? model.PassportNumber ?? string.Empty;

        // The API is the rule for what a mobile number / email / NIC looks like (the kiosk form checks the same things).
        string? countryIso = (await _lookupRepository.GetCountries(token)).FirstOrDefault(c => c.Id == model.CountryId)?.Code;

        var mobileCheck = ContactValidation.ValidateMobile(model.MobileNumber, countryIso);

        if (mobileCheck.IsValid is false) return new(new OperationFailedException("MobileNumber", mobileCheck.Error!));

        if (string.IsNullOrWhiteSpace(model.Email) is false && ContactValidation.IsValidEmail(model.Email) is false)
            return new(new OperationFailedException("Email", "Enter a valid email address, for example name@example.com"));

        if (model.VisitorIdentityType is Facets.SharedKernal.AppEnums.VisitorIdentityType.NIC && ContactValidation.IsValidSriLankanNic(model.NICNumber, out var nicProblem) is false)
            return new(new OperationFailedException("NICNumber", nicProblem));

        // 0a. The days chosen must be days of this event that have not passed (the kiosk screen only offers those; a crafted request is refused here).
        if (model.EventDateIDs is { Count: > 0 })
        {
            var eventForDays = await _eventService.GetEventById(context.EventId, token);

            if (eventForDays.Data is null) return new(new OperationFailedException("Event", "The event could not be found"));

            string? dayProblem = Facets.Core.Events.EventDayDefaults.SelectionProblem(model.EventDateIDs.Distinct().ToList(), eventForDays.Data.EventDates);

            if (dayProblem is not null) return new(new OperationFailedException("EventDateIDs", dayProblem));
        }

        // 0. Only visitor pass types can be issued at a self-service kiosk. Staff categories (organizer, security,
        //    exhibitor, sponsor ...) are complimentary and issued by staff; a crafted request must not get one.
        var categoryType = await _passCategoryService.GetPassCategoryType(context.EventId, model.PassCategoryId, token);

        if (PublicPassCategoryRules.IsOpenToPublic(categoryType) is false)
            return new(new OperationFailedException("PassCategoryId", "This pass type is not available at the kiosk"));

        string? countryProblem = PublicPassCategoryRules.CountryProblem(categoryType, countryIso);

        if (countryProblem is not null) return new(new OperationFailedException("CountryId", countryProblem));

        // 1. Find or create the visitor. A returning visitor (or a half-created one from an earlier failed
        //    attempt) is reused; creating them again would be refused as a duplicate.
        var existingVisitor = await _visitorStore.SearchVisitor(identityNumber, token);

        if (PublicPassCategoryRules.RequiresAssocifyMembership(categoryType)
            && existingVisitor is not { Success: true, Data.IsAssocifyMember: true })
            return new(new OperationFailedException("PassCategoryId", "The member pass is only for registered association members"));

        Guid visitorId;

        if (existingVisitor is { Success: true, Data: { IsRegisteredToFacets: true, VisitorId: not null } found })
        {
            visitorId = found.VisitorId!.Value;
        }
        else
        {
            var visitorResponse = await _visitorStore.Register(MapToRegisterVisitorDto(model), registerOnline: false, token);

            if (visitorResponse.Success is false) return new(visitorResponse.Errors);

            visitorId = visitorResponse.Data!.Id;
        }

        // 2. Persist the uploaded identity documents via the existing document-upload service.
        if (model.Files is { Count: > 0 })
        {
            var documentsResponse = await _visitorService.AddDocumentsToExistingVisitor(visitorId, model.Files, token);

            if (documentsResponse.Success is false) return new(documentsResponse.Errors);
        }

        // 3. Create the event registration via the existing registration store. It is created Confirmed
        //    and flipped to Pending below (only when a payment is required) AFTER the invoice is built,
        //    so the invoice-create lookup can still see it (mirrors the A2 pending-checkout flow).
        //    When the device sent no explicit day selection, default to the whole event (all of its
        //    event-date ids) so the registration still gets attendance schedules → a valid pass.
        //    An earlier attempt may have left a Pending/Abandoned registration (hidden by a query filter, and
        //    only one live registration per event+visitor is allowed): pick that one up instead of failing.
        Guid registrationId;

        var existingRegistration = await _visitorRegistrationRepository
                                         .GetProjectedRegistrationBySpec(new CheckoutExistingRegistrationSpec(context.EventId, visitorId), token);

        if (existingRegistration is null)
        {
            var eventDateIds = await ResolveEventDateIds(model.EventDateIDs, context.EventId, token);

            var registrationResponse = await _visitorRegistrationStore
                                             .RegisterOnlineVisitorToEvent(MapToOnlineRegistrationDto(model, visitorId, eventDateIds), token);

            if (registrationResponse.Success is false) return new(registrationResponse.Errors);

            registrationId = registrationResponse.Data!.Id;
        }
        else
        {
            if (existingRegistration.Status is RegistrationStatus.Confirmed)
                return new(new OperationFailedException("Registration", "This visitor is already registered for this event"));

            if (existingRegistration.PassCategoryId != model.PassCategoryId)
                return new(new OperationFailedException("Registration", "An earlier registration for a different pass type is still unfinished. Please see the help desk."));

            var pending = await _visitorRegistrationRepository
                                .GetRegistrationBySpec(new CheckoutRegistrationEntitySpec(existingRegistration.Id), token, asTracking: true);

            if (pending is null) return new(new NotFoundException(nameof(existingRegistration.Id), "Registration", existingRegistration.Id));

            // Visible again so the invoice lookup below can find it; flipped back to Pending after (paid path).
            pending.Confirm();

            await _visitorRegistrationRepository.SaveChangesAsync(token);

            registrationId = existingRegistration.Id;
        }

        // 4-6. The registration now exists as Confirmed (it must be, for the invoice lookup). If anything below
        //      fails, put it back to hidden/Pending so the visitor is not left "registered" without paying.
        ResponseResult<KioskRegistrationCreatedDto> result;

        try
        {
            result = await CreateInvoiceAndFinish(context, visitorId, registrationId, token);
        }
        catch
        {
            await HideUnpaidRegistration(registrationId, token);
            throw;
        }

        if (result.Success is false) await HideUnpaidRegistration(registrationId, token);

        return result;
    }

    private async Task<ResponseResult<KioskRegistrationCreatedDto>> CreateInvoiceAndFinish(KioskDeviceContext context,
                                                                                            Guid visitorId,
                                                                                            Guid registrationId,
                                                                                            CancellationToken token)
    {
        // 4. Build the invoice attributed to the DEVICE'S COUNTER and marked on-site, so kiosk revenue
        //    appears in the collection report under that counter (mirrors MakePaymentOnsite).
        CreateInvoiceDto createInvoice = new(VisitorRegistrationId: registrationId,
                                             VisitorId: visitorId,
                                             EventId: context.EventId,
                                             RegistrationCounterId: context.RegistrationCounterId,
                                             IsOnlinePayment: false,
                                             InvoicedOnSite: true);

        var invoiceResponse = await _invoiceStore.CreateInvoice(createInvoice, token);

        if (invoiceResponse.Success is false) return new(invoiceResponse.Errors);

        var invoice = invoiceResponse.Data!;
        var invoiceId = invoice.Id;
        var amount = invoice.TotalAmount;

        await _invoiceRepository.SaveChangesAsync(token);

        // 5. ZERO-FEE FAST PATH: free invoice → finalise immediately (confirm + issue pass token).
        if (invoice.PaymentStatus is PaymentStatus.Free)
        {
            var finaliseResponse = await FinaliseOnsite(invoiceId, paymentReference: null, lastFour: null, token);

            if (finaliseResponse.Success is false) return new(finaliseResponse.Errors);

            var pass = await TryGetPassView(registrationId, token);

            return new(new KioskRegistrationCreatedDto(registrationId, visitorId, invoiceId, amount, RequiresPayment: false, Pass: pass));
        }

        // 6. PAID PATH: mark the registration Pending (hidden until payment completes) and return.
        var registration = await _visitorRegistrationRepository.FindById(registrationId);

        if (registration is null) return new(new NotFoundException(nameof(registrationId), "Registration", registrationId));

        registration.SetPending();

        await _visitorRegistrationRepository.SaveChangesAsync(token);

        return new(new KioskRegistrationCreatedDto(registrationId, visitorId, invoiceId, amount, RequiresPayment: true));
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

    public async Task<ResponseResult<KioskTerminalSessionDto>> StartTerminalPayment(KioskDeviceContext context, Guid invoiceId, CancellationToken token)
    {
        var invoice = await LoadScopedInvoice(context, invoiceId, token);

        if (invoice is null) return new(new NotFoundException(nameof(invoiceId), "Invoice", invoiceId));

        if (invoice.PaymentStatus is not PaymentStatus.Unpaid)
            return new(new OperationFailedException("Invoice", "Invoice does not require a terminal payment"));

        var session = await _kioskPaymentTerminal.StartPayment(invoice.TotalAmount, invoice.ReferenceNumber, context.DeviceId, token);

        return new(new KioskTerminalSessionDto(session.SessionId, invoiceId, invoice.TotalAmount));
    }

    public async Task<ResponseResult<KioskTerminalStatusDto>> PollTerminalPayment(KioskDeviceContext context,
                                                                                  Guid invoiceId,
                                                                                  string sessionId,
                                                                                  CancellationToken token)
    {
        var invoice = await LoadScopedInvoice(context, invoiceId, token);

        if (invoice is null) return new(new NotFoundException(nameof(invoiceId), "Invoice", invoiceId));

        var status = await _kioskPaymentTerminal.GetStatus(sessionId, token);

        if (status is not KioskTerminalPaymentStatus.Approved)
        {
            if (status is KioskTerminalPaymentStatus.Declined)
                _logger.LogWarning("Kiosk terminal payment {SessionId} for invoice {InvoiceId} was declined: {Reason}", sessionId, invoiceId,
                                   await _kioskPaymentTerminal.GetFailureReason(sessionId, token) ?? "no reason given");

            return new(new KioskTerminalStatusDto(status, RegistrationFinalised: false));
        }

        // Approved → finalise as an on-site card payment. A real terminal reports its own approval reference and the end of the card
        // number: those are recorded on the payment (the invoice reference is the fallback for a terminal that reports nothing).
        var approval = await _kioskPaymentTerminal.GetApproval(sessionId, token);

        var finaliseResponse = await FinaliseOnsite(invoiceId, paymentReference: approval?.Reference ?? invoice.ReferenceNumber, lastFour: approval?.LastFourDigits, token);

        if (finaliseResponse.Success is false) return new(finaliseResponse.Errors);

        var pass = await TryGetPassView(invoice.VisitorRegistrationId, token);

        return new(new KioskTerminalStatusDto(KioskTerminalPaymentStatus.Approved, RegistrationFinalised: true, Pass: pass));
    }

    public async Task<ResponseResult> CancelTerminalPayment(KioskDeviceContext context, string sessionId, CancellationToken token)
    {
        await _kioskPaymentTerminal.Cancel(sessionId, token);

        return new();
    }

    public async Task<ResponseResult<KioskStaffAssistResultDto>> StaffAssistFinalise(KioskDeviceContext context, Guid invoiceId, KioskStaffAssistPaymentDto model, CancellationToken token)
    {
        if (string.IsNullOrWhiteSpace(model.ReferenceNumber))
            return new(new BadRequestException(nameof(model.ReferenceNumber), "An approval reference number is required"));

        var invoice = await LoadScopedInvoice(context, invoiceId, token);

        if (invoice is null) return new(new NotFoundException(nameof(invoiceId), "Invoice", invoiceId));

        if (invoice.PaymentStatus is not PaymentStatus.Unpaid)
            return new(new OperationFailedException("Invoice", "Invoice does not require a payment"));

        var finaliseResponse = await FinaliseOnsite(invoiceId, model.ReferenceNumber.Trim(), model.LastFourDigitsOfCard, token);

        if (finaliseResponse.Success is false) return new(finaliseResponse.Errors);

        var pass = await TryGetPassView(invoice.VisitorRegistrationId, token);

        return new(new KioskStaffAssistResultDto(pass));
    }

    // On-site card payment finalisation (isOnlinePayment:false), reusing the shared A2 finaliser.
    private Task<ResponseResult> FinaliseOnsite(Guid invoiceId, string? paymentReference, string? lastFour, CancellationToken token)
    {
        return _checkoutFinalisationService.Finalise(new CheckoutFinalisationContext(InvoiceId: invoiceId,
                                                                                     PaymentMethod: PaymentMethod.Card,
                                                                                     IsOnlinePayment: false,
                                                                                     PaymentReference: paymentReference,
                                                                                     LastFourDigitsOfCard: lastFour),
                                                     token);
    }

    // Loads the invoice context and enforces that it belongs to the authenticated device's counter.
    private async Task<KioskInvoiceContextDto?> LoadScopedInvoice(KioskDeviceContext context, Guid invoiceId, CancellationToken token)
    {
        var invoice = await _invoiceRepository.GetProjectedInvoiceBySpec(new KioskInvoiceContextSpec(invoiceId), token);

        if (invoice is null || invoice.RegistrationCounterId != context.RegistrationCounterId) return null;

        return invoice;
    }

    private static RegisterVisitorDto MapToRegisterVisitorDto(KioskWalkInRegistrationDto model)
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

    private static VisitorOnlineEventRegistrationDto MapToOnlineRegistrationDto(KioskWalkInRegistrationDto model, Guid visitorId, IEnumerable<Guid> eventDateIds)
    {
        return new VisitorOnlineEventRegistrationDto
        {
            VisitorId = visitorId,
            PassCategoryId = model.PassCategoryId,
            EventDateIDs = eventDateIds,
            PavilionSessionIDs = model.PavilionSessionIDs
        };
    }

    // Additive default: when the device supplied explicit day selections they are used unchanged
    // (legacy behaviour). When none are supplied, resolve ALL of the event's event-date ids via the
    // existing IEventService.GetEventById accessor (EventDates = id→date) so the walk-in visitor is
    // registered for the whole event. Server-side only; the event id is the device's stamped event.
    private async Task<IEnumerable<Guid>> ResolveEventDateIds(IEnumerable<Guid>? suppliedIds, Guid eventId, CancellationToken token)
    {
        if (suppliedIds is not null && suppliedIds.Any()) return suppliedIds;

        var eventResponse = await _eventService.GetEventById(eventId, token);

        // Today and later only (see EventDayDefaults): a visitor arriving on day 2 gets the remaining days.
        return eventResponse.Data is null
            ? Enumerable.Empty<Guid>()
            : Facets.Core.Events.EventDayDefaults.UpcomingDayIds(eventResponse.Data.EventDates);
    }

    // Fetches the printable pass view for a finalised registration. Returns null when the pass is not
    // (yet) available so callers can leave the response's nullable Pass field empty without failing.
    private async Task<PassViewDto?> TryGetPassView(Guid registrationId, CancellationToken token)
    {
        var response = await _passDocumentService.GetPassView(registrationId, token);

        return response.Success ? response.Data : null;
    }
}
