using Facets.Core.Common.Interfaces;
using Facets.Core.Counters.Interfaces;
using Facets.Core.Counters.Specs;
using Facets.Core.Events.Interfaces;
using Facets.Core.Kiosks.DTOs;
using Facets.Core.Kiosks.Entities;
using Facets.Core.Kiosks.Interfaces;
using Facets.Core.Kiosks.Specs;
using Facets.SharedKernal.Exceptions;
using Facets.SharedKernal.Models;
using Facets.SharedKernal.Responses;
using Microsoft.Extensions.Options;

namespace Facets.Core.Kiosks.Services;

internal sealed class KioskDeviceService : IKioskDeviceService
{
    /// <summary>Validity window of a one-time provisioning code (admin hands the device the code to enrol).</summary>
    private static readonly TimeSpan ProvisioningCodeValidity = TimeSpan.FromDays(7);

    private readonly IKioskDeviceRepository _kioskDeviceRepository;
    private readonly IRegistrationCounterRepository _registrationCounterRepository;

    private readonly IEventRepository _eventRepository;
    private readonly IHostEnvironmentInfo _hostEnv;
    private readonly KioskSecuritySettings _securitySettings;

    /// <summary>Fixed marker id recorded as the actor for open-mode kiosk writes (no device row exists).</summary>
    public static readonly Guid OpenModeDeviceId = new("0b0b0b0b-0b0b-4b0b-8b0b-0b0b0b0b0b0b");

    public KioskDeviceService(IKioskDeviceRepository kioskDeviceRepository,
                              IRegistrationCounterRepository registrationCounterRepository,
                              IEventRepository eventRepository,
                              IHostEnvironmentInfo hostEnv,
                              IOptions<KioskSecuritySettings> securitySettings)
    {
        _kioskDeviceRepository = kioskDeviceRepository;
        _registrationCounterRepository = registrationCounterRepository;
        _eventRepository = eventRepository;
        _hostEnv = hostEnv;
        _securitySettings = securitySettings.Value;
    }

    public bool DeviceAuthRequired => _securitySettings.RequireDeviceAuth;

    public async Task<KioskOpenResolution> ResolveOpenContext(CancellationToken token)
    {
        Guid? eventId = _securitySettings.EventId;
        Guid? counterId = _securitySettings.CounterId;

        // Outside Development, open mode must be told exactly which event and counter to use.
        if (_hostEnv.IsDevelopment is false && (eventId is null || counterId is null))
            return new(null, "Kiosk open mode needs KioskSecurity:EventId and KioskSecurity:CounterId (or enable KioskSecurity:RequireDeviceAuth).");

        if (eventId is null)
        {
            var newest = await _eventRepository.GetProjectedEventBySpec(new KioskDefaultEventSpec(), token);

            if (newest == Guid.Empty) return new(null, "No active event found. Activate an event first.");

            eventId = newest;
        }

        var resolvedCounter = await _registrationCounterRepository
                                    .GetProjectedRegistrationCounterBySpec(new KioskCounterSpec(eventId.Value, counterId), token);

        if (resolvedCounter == Guid.Empty)
            return new(null, "No registration counter found for the kiosk's event. Create a counter (or set KioskSecurity:CounterId).");

        return new(new KioskDeviceAuthContext(OpenModeDeviceId, resolvedCounter, eventId.Value), null);
    }

    public async Task<ResponseResult<KioskDeviceCreatedDto>> CreateDevice(Guid eventId, CreateKioskDeviceDto model, CancellationToken token)
    {
        if (string.IsNullOrWhiteSpace(model.Name))
            return new(new BadRequestException(nameof(model.Name), "Kiosk device name is required"));

        // The device may only be bound to a counter that belongs to this event.
        var counter = await _registrationCounterRepository
                            .GetProjectedRegistrationCounterBySpec(new RegistrationCounterByIdSpec(eventId, model.RegistrationCounterId), token);

        if (counter is null)
            return new(new NotFoundException(nameof(model.RegistrationCounterId), "Registration counter", model.RegistrationCounterId));

        string provisioningCode = KioskSecret.Generate(byteLength: 24);
        DateTimeOffset expiresAt = DateTimeOffset.UtcNow.Add(ProvisioningCodeValidity);

        KioskDevice device = new(model.Name.Trim(), model.RegistrationCounterId, KioskSecret.Hash(provisioningCode), expiresAt);

        _kioskDeviceRepository.Add(device);

        await _kioskDeviceRepository.SaveChangesAsync(token);

        // Raw provisioning code returned ONCE; only its hash is stored.
        return new(new KioskDeviceCreatedDto(device.Id, device.Name, device.RegistrationCounterId, provisioningCode, expiresAt));
    }

    public async Task<ResponseResult<IReadOnlyList<KioskDeviceDto>>> GetDevices(Guid eventId, Paginator paginator, CancellationToken token)
    {
        var (list, totalRecords) = await _kioskDeviceRepository.GetProjectedListBySpec(paginator, new KioskDeviceListSpec(eventId), token);

        return new(list, totalRecords);
    }

    public async Task<ResponseResult> RevokeDevice(Guid eventId, Guid deviceId, CancellationToken token)
    {
        var device = await _kioskDeviceRepository.GetById(deviceId, token, asTracking: true);

        // Scope the revoke to the event: the device's counter must belong to it.
        if (device is null || device.RegistrationCounter is null || device.RegistrationCounter.EventId != eventId)
            return new(new NotFoundException(nameof(deviceId), "Kiosk device", deviceId));

        device.Revoke();

        await _kioskDeviceRepository.SaveChangesAsync(token);

        return new();
    }

    public async Task<ResponseResult<KioskDeviceProvisionedDto>> Provision(ProvisionKioskDeviceDto model, CancellationToken token)
    {
        if (string.IsNullOrWhiteSpace(model.ProvisioningCode))
            return new(new BadRequestException(nameof(model.ProvisioningCode), "Provisioning code is required"));

        var device = await _kioskDeviceRepository.GetByProvisioningCodeHash(KioskSecret.Hash(model.ProvisioningCode.Trim()), token);

        if (device is null)
            return new(new OperationFailedException(nameof(model.ProvisioningCode), "Invalid or already-used provisioning code"));

        string deviceToken = KioskSecret.Generate(byteLength: 32);

        var provisionResult = device.Provision(KioskSecret.Hash(deviceToken), DateTimeOffset.UtcNow);

        if (provisionResult.Success is false) return new(provisionResult.Errors);

        await _kioskDeviceRepository.SaveChangesAsync(token);

        // Raw device token returned ONCE; only its hash is stored.
        return new(new KioskDeviceProvisionedDto(device.Id, device.RegistrationCounterId, deviceToken));
    }

    public async Task<KioskDeviceAuthContext?> Authenticate(string rawDeviceToken, CancellationToken token)
    {
        if (string.IsNullOrWhiteSpace(rawDeviceToken)) return null;

        var device = await _kioskDeviceRepository.GetActiveByTokenHash(KioskSecret.Hash(rawDeviceToken.Trim()), token);

        // RegistrationCounter is required; a null here means its counter was soft-deleted → unusable.
        if (device is null || device.RegistrationCounter is null) return null;

        await _kioskDeviceRepository.TouchLastSeen(device.Id, DateTimeOffset.UtcNow, token);

        return new KioskDeviceAuthContext(device.Id, device.RegistrationCounterId, device.RegistrationCounter.EventId);
    }
}
