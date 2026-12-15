using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Api.Migrations
{
    /// <inheritdoc />
    public partial class ConvertTimeBasedOtherToPartOfDay : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // Part of a day is recorded one way now (docs/decisions/0033): an Other with a
            // time becomes a PartOfDay, keeping its dates, times and note. Integers, since
            // the column stores them: 1 is AbsenceType.Other and 2 AbsenceType.PartOfDay.
            migrationBuilder.Sql(
                "UPDATE \"Absences\" SET \"Type\" = 2 WHERE \"Type\" = 1 AND \"StartTime\" IS NOT NULL;");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // Nothing to undo that can be told apart: a converted row is like any other
            // PartOfDay, and turning every PartOfDay into an Other would be wrong for most.
        }
    }
}
