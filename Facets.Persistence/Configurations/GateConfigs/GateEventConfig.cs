using Facets.Core.Gates.Entities;
using Facets.SharedKernal;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Facets.Persistence.Configurations.GateConfigs;

internal sealed class GateEventConfig : IEntityTypeConfiguration<GateEvent>
{
    public void Configure(EntityTypeBuilder<GateEvent> builder)
    {
        builder.HasKey(x => x.Id);

        builder.Property(x => x.GateName).IsRequired().HasMaxLength(AppConstants.StringLengths.FirstName);

        builder.Property(x => x.VisitorName).IsRequired(false).HasMaxLength(AppConstants.StringLengths.ShortDescription);
        builder.Property(x => x.PassCategory).IsRequired(false).HasMaxLength(AppConstants.StringLengths.FirstName);

        // Warn-rule lookup: today's scans for one registration.
        builder.HasIndex(x => new { x.EventId, x.VisitorRegistrationId, x.ScheduleDate });

        // Gate screen: recent scans (newest first) and today's counters for the event.
        builder.HasIndex(x => new { x.EventId, x.Timestamp });
    }
}
