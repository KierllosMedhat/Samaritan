using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace SamaritanAPI.Migrations
{
    /// <inheritdoc />
    public partial class SyncModelsAndRelationships : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.RenameColumn(
                name: "RequestTimeline",
                table: "Requests",
                newName: "Timeline");

            migrationBuilder.RenameColumn(
                name: "RequestLevel",
                table: "Requests",
                newName: "RequestStatus");

            migrationBuilder.RenameColumn(
                name: "Text",
                table: "Notifications",
                newName: "Title");

            migrationBuilder.AddColumn<string>(
                name: "Body",
                table: "Notifications",
                type: "nvarchar(max)",
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<DateTime>(
                name: "SentAt",
                table: "Notifications",
                type: "datetime2",
                nullable: false,
                defaultValue: new DateTime(1, 1, 1, 0, 0, 0, 0, DateTimeKind.Unspecified));

            migrationBuilder.AlterColumn<int>(
                name: "Status",
                table: "AspNetUsers",
                type: "int",
                nullable: false,
                defaultValue: 0,
                oldClrType: typeof(int),
                oldType: "int",
                oldNullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Role",
                table: "AspNetUsers",
                type: "nvarchar(max)",
                nullable: false,
                defaultValue: "");

            migrationBuilder.CreateTable(
                name: "AppUserRequest",
                columns: table => new
                {
                    DiallersId = table.Column<string>(type: "nvarchar(450)", nullable: false),
                    RequestId = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AppUserRequest", x => new { x.DiallersId, x.RequestId });
                    table.ForeignKey(
                        name: "FK_AppUserRequest_AspNetUsers_DiallersId",
                        column: x => x.DiallersId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_AppUserRequest_Requests_RequestId",
                        column: x => x.RequestId,
                        principalTable: "Requests",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "AppUserRequest1",
                columns: table => new
                {
                    Request1Id = table.Column<int>(type: "int", nullable: false),
                    SubleadersId = table.Column<string>(type: "nvarchar(450)", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AppUserRequest1", x => new { x.Request1Id, x.SubleadersId });
                    table.ForeignKey(
                        name: "FK_AppUserRequest1_AspNetUsers_SubleadersId",
                        column: x => x.SubleadersId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_AppUserRequest1_Requests_Request1Id",
                        column: x => x.Request1Id,
                        principalTable: "Requests",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_AppUserRequest_RequestId",
                table: "AppUserRequest",
                column: "RequestId");

            migrationBuilder.CreateIndex(
                name: "IX_AppUserRequest1_SubleadersId",
                table: "AppUserRequest1",
                column: "SubleadersId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "AppUserRequest");

            migrationBuilder.DropTable(
                name: "AppUserRequest1");

            migrationBuilder.DropColumn(
                name: "Body",
                table: "Notifications");

            migrationBuilder.DropColumn(
                name: "SentAt",
                table: "Notifications");

            migrationBuilder.DropColumn(
                name: "Role",
                table: "AspNetUsers");

            migrationBuilder.RenameColumn(
                name: "Timeline",
                table: "Requests",
                newName: "RequestTimeline");

            migrationBuilder.RenameColumn(
                name: "RequestStatus",
                table: "Requests",
                newName: "RequestLevel");

            migrationBuilder.RenameColumn(
                name: "Title",
                table: "Notifications",
                newName: "Text");

            migrationBuilder.AlterColumn<int>(
                name: "Status",
                table: "AspNetUsers",
                type: "int",
                nullable: true,
                oldClrType: typeof(int),
                oldType: "int");
        }
    }
}
