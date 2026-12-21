using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Facets.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddKioskDeviceTable : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "KioskDevice",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CreatedOn = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    CreatedBy = table.Column<string>(type: "nvarchar(250)", maxLength: 250, nullable: true),
                    UpdatedOn = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    UpdatedBy = table.Column<string>(type: "nvarchar(250)", maxLength: 250, nullable: true),
                    Name = table.Column<string>(type: "nvarchar(250)", maxLength: 250, nullable: false),
                    HashedDeviceToken = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: true),
                    RegistrationCounterId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Status = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    LastSeenAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    ProvisioningCodeHash = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: true),
                    ProvisioningCodeExpiresAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    Provisioned = table.Column<bool>(type: "bit", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_KioskDevice", x => x.Id);
                    table.ForeignKey(
                        name: "FK_KioskDevice_VisitorRegistrationCounter_RegistrationCounterId",
                        column: x => x.RegistrationCounterId,
                        principalTable: "VisitorRegistrationCounter",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_KioskDevice_HashedDeviceToken",
                table: "KioskDevice",
                column: "HashedDeviceToken",
                unique: true,
                filter: "[HashedDeviceToken] IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_KioskDevice_ProvisioningCodeHash",
                table: "KioskDevice",
                column: "ProvisioningCodeHash",
                filter: "[ProvisioningCodeHash] IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_KioskDevice_RegistrationCounterId",
                table: "KioskDevice",
                column: "RegistrationCounterId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "KioskDevice");
        }
    }
}
