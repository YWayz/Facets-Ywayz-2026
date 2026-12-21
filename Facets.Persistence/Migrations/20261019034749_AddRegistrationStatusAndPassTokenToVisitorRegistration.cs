using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Facets.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddRegistrationStatusAndPassTokenToVisitorRegistration : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "PassToken",
                table: "VisitorRegistration",
                type: "nvarchar(2048)",
                maxLength: 2048,
                nullable: true);

            // Existing registrations must stay visible/unchanged → default to Confirmed.
            // New online pending checkouts set Pending explicitly in code.
            migrationBuilder.AddColumn<string>(
                name: "Status",
                table: "VisitorRegistration",
                type: "nvarchar(64)",
                maxLength: 64,
                nullable: false,
                defaultValue: "Confirmed");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "PassToken",
                table: "VisitorRegistration");

            migrationBuilder.DropColumn(
                name: "Status",
                table: "VisitorRegistration");
        }
    }
}
