using Facets.Core.Passes.Entities;
using Facets.Persistence.Utilities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using static Facets.SharedKernal.AppEnums;

namespace Facets.Persistence.Configurations.SettingsConfigs;

internal sealed class PassCategorySettingsConfig : IEntityTypeConfiguration<PassCategorySettings>
{
    public void Configure(EntityTypeBuilder<PassCategorySettings> builder)
    {
        builder.HasKey(x => x.Id);

        builder.HasOne(a => a.PassCategory)
               .WithMany(a => a.PassCategorySettings)
               .IsRequired(false)
               .HasForeignKey(a => a.PassCategoryId);

        builder.Property(p => p.Rate).DecimalPrecision();
        builder.Property(p => p.DiscountedRate).DecimalPrecision();
        builder.Property(p => p.MultiDayMaximumTotal).HasPrecision(18, 2);

        builder.ToTable(name: nameof(PassCategorySettings),
                       table => table.IsTemporal());

        builder.Property(p => p.RateType)
                        .HasDefaultValue(RateType.PerDayRate);
    }
}
