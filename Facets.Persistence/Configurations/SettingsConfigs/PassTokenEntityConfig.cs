using Facets.Core.Security.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Facets.Persistence.Configurations.SettingsConfigs;

internal sealed class PassTokenEntityConfig : IEntityTypeConfiguration<PassToken>
{
    public void Configure(EntityTypeBuilder<PassToken> builder)
    {
        builder.HasKey(k => k.Id);

        builder.Property(k => k.Jti).IsRequired().HasMaxLength(64);
        builder.HasIndex(p => p.Jti).IsUnique();

        builder.Property(k => k.RevokedReason).HasMaxLength(256);
    }
}
