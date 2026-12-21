using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Facets.Persistence.Migrations
{
    /// <summary>
    /// Counts wrong guesses against an OTP code so a 6-digit code cannot be brute-forced.
    /// (Only the column: the generator also emitted a time-zone-only change to the seeded admin user's
    /// CreatedOn, which was removed on purpose - it must not touch production data.)
    /// </summary>
    public partial class AddOtpFailedAttempts : Migration
    {
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "FailedAttempts",
                table: "OTPQueue",
                type: "int",
                nullable: false,
                defaultValue: 0);
        }

        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "FailedAttempts",
                table: "OTPQueue");
        }
    }
}
