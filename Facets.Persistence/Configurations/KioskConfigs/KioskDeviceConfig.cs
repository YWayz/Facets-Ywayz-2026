using Facets.Core.Kiosks.Entities;
using Facets.SharedKernal;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Facets.Persistence.Configurations.KioskConfigs;

internal sealed class KioskDeviceConfig : IEntityTypeConfiguration<KioskDevice>
{
    public void Configure(EntityTypeBuilder<KioskDevice> builder)
    {
        builder.HasKey(x => x.Id);

        builder.Property(x => x.Name).IsRequired().HasMaxLength(AppConstants.StringLengths.FirstName);

        // Only SHA-256 hashes (lowercase hex, 64 chars) are stored — never the raw secrets.
        builder.Property(x => x.HashedDeviceToken).IsRequired(false).HasMaxLength(AppConstants.StringLengths.IdentityNumber);
        builder.Property(x => x.ProvisioningCodeHash).IsRequired(false).HasMaxLength(AppConstants.StringLengths.IdentityNumber);

        // Fast, collision-safe lookups for the auth and provisioning paths.
        builder.HasIndex(x => x.HashedDeviceToken).IsUnique().HasFilter("[HashedDeviceToken] IS NOT NULL");
        builder.HasIndex(x => x.ProvisioningCodeHash).HasFilter("[ProvisioningCodeHash] IS NOT NULL");

        builder.HasOne(x => x.RegistrationCounter)
               .WithMany()
               .HasForeignKey(x => x.RegistrationCounterId)
               .OnDelete(DeleteBehavior.Restrict);
    }
}
