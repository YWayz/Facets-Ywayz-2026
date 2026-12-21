using Facets.Core.Participants.Entities;
using Facets.Core.Payments.Entities;
using Facets.Persistence;
using Microsoft.Azure.Functions.Worker;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using static Facets.SharedKernal.AppEnums;

namespace Facets.FunctionApp.CP.CleanupAbandonedCheckouts;

/// <summary>
/// Sweeps stale pending online checkouts (Checkpoint A2). A registration that is still
/// <see cref="RegistrationStatus.Pending"/>, older than <see cref="AbandonThresholdMinutes"/>, and has
/// no settled (Paid/Free) invoice is marked <see cref="RegistrationStatus.Abandoned"/>.
/// <para>
/// Conservative and reversible: it only flips a status (soft), never hard-deletes. The still-unpaid
/// invoice is left as-is; the existing invoice-create path (CancelUnpaidInvoices) cancels it if the
/// visitor starts a fresh checkout. Pending/abandoned rows are hidden by a global query filter, so
/// <c>IgnoreQueryFilters()</c> is required to see them here.
/// </para>
/// </summary>
public sealed class CleanupAbandonedCheckoutsTimerTrigger
{
    private const int AbandonThresholdMinutes = 30;

    private readonly AppDbContext _dbContext;
    private readonly ILogger _logger;

    public CleanupAbandonedCheckoutsTimerTrigger(AppDbContext dbContext, ILoggerFactory loggerFactory)
    {
        _dbContext = dbContext;
        _logger = loggerFactory.CreateLogger<CleanupAbandonedCheckoutsTimerTrigger>();
    }

    [Function(nameof(CleanupAbandonedCheckoutsTimerTrigger))]
    public async Task Run([TimerTrigger("%CleanupAbandonedCheckoutsCron%")] TimerInfo myTimer)
    {
        var threshold = DateTimeOffset.UtcNow.AddMinutes(-AbandonThresholdMinutes);

        var pendingRegistrations = await _dbContext.Set<VisitorRegistration>()
                                                   .IgnoreQueryFilters()
                                                   .AsTracking()
                                                   .Where(r => r.Status == RegistrationStatus.Pending && r.CreatedOn < threshold)
                                                   .ToListAsync();

        if (pendingRegistrations.Count is 0) return;

        var registrationIds = pendingRegistrations.Select(r => r.Id).ToList();

        var settledRegistrationIds = await _dbContext.Set<Invoice>()
                                                     .IgnoreQueryFilters()
                                                     .Where(i => registrationIds.Contains(i.VisitorRegistrationId) &&
                                                                 i.InvoiceCancelled == false &&
                                                                 (i.PaymentStatus == PaymentStatus.Paid || i.PaymentStatus == PaymentStatus.Free))
                                                     .Select(i => i.VisitorRegistrationId)
                                                     .Distinct()
                                                     .ToListAsync();

        int abandonedCount = 0;

        foreach (var registration in pendingRegistrations)
        {
            // Leave anything that has a settled invoice (it is being / will be confirmed).
            if (settledRegistrationIds.Contains(registration.Id)) continue;

            registration.MarkAsAbandoned();
            abandonedCount++;
        }

        if (abandonedCount is 0) return;

        await _dbContext.SaveChangesAsync();

        _logger.LogInformation("Marked {AbandonedCount} stale pending checkout(s) as abandoned", abandonedCount);
    }
}
