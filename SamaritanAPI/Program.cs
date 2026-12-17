
using System.Text;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.StaticFiles;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi.Models;
using SamaritanAPI.Authentication;
using SamaritanAPI.Data;
using SamaritanAPI.Hubs;
using SamaritanAPI.Repositories;
using SamaritanAPI.Repositories.Interfaces;
using SamaritanAPI.Services;

namespace SamaritanAPI
{
    public class Program
    {
        public static async Task Main(string[] args)
        {
            var builder = WebApplication.CreateBuilder(args);

            // Add services to the container.

            builder.Services.AddControllers()
                .AddJsonOptions(options =>
                {
                    options.JsonSerializerOptions.ReferenceHandler = ReferenceHandler.IgnoreCycles;
                });

            builder.Services.AddHttpContextAccessor();
            builder.Services.AddSignalR();

            var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>()
                ?? ["http://localhost:4200", "https://localhost:4200", "http://127.0.0.1:4200", "http://localhost", "https://localhost", "capacitor://localhost"];
            builder.Services.AddCors(options =>
            {
                options.AddPolicy("SamaritanWeb", policy =>
                {
                    policy.WithOrigins(allowedOrigins)
                        .SetIsOriginAllowed(origin =>
                        {
                            if (allowedOrigins.Contains(origin, StringComparer.OrdinalIgnoreCase)) return true;
                            if (Uri.TryCreate(origin, UriKind.Absolute, out var uri))
                                return uri.IsLoopback || uri.Scheme == "capacitor" || uri.Host.StartsWith("192.168.") || uri.Host.StartsWith("10.");
                            return false;
                        })
                        .AllowAnyHeader()
                        .AllowAnyMethod()
                        .AllowCredentials();
                });
            });

            builder.Services.AddEndpointsApiExplorer();
            builder.Services.AddSwaggerGen(c =>
            {
                c.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
                {
                    Description = "JWT Authorization header using the bearer scheme. Example Example: \"Authorization: Bearer {token}\"",
                    Name = "Authorization",
                    In = ParameterLocation.Header,
                    Type = SecuritySchemeType.ApiKey,
                    Scheme = "Bearer"
                });
                c.AddSecurityRequirement(new OpenApiSecurityRequirement
                {
                    {
                        new OpenApiSecurityScheme
                        {
                            Reference = new OpenApiReference
                            {
                                Type = ReferenceType.SecurityScheme,
                                Id = "Bearer"
                            }
                        },
                        new string[] {}
                    }
                });
            });
            
            builder.Services.AddScoped<ICallRepository, CallRepository>();
            builder.Services.AddScoped<INoteRepository, NoteRepository>();
            builder.Services.AddScoped<INotificationRepository, NotificationRepository>();
            builder.Services.AddScoped<IPatientRepository, PatientRepository>();
            builder.Services.AddScoped<IDonorRepository, DonorRepository>();
            builder.Services.AddScoped<DonorExcelImportService>();
            builder.Services.AddScoped<IServantCompanionRepository, ServantCompanionRepository>();
            builder.Services.AddScoped<IRequestRepository, RequestRepository>();

            builder.Services.AddSingleton<SeedingServices>();

            builder.Services.AddDbContext<ApplicationDbContext>(options =>
            {
                options.UseSqlServer(builder.Configuration.GetConnectionString("DefaultConnection"));
            });
            builder.Services.AddIdentity<AppUser, IdentityRole>()
                .AddEntityFrameworkStores<ApplicationDbContext>()
                .AddDefaultTokenProviders();

            builder.Services.AddAuthentication(options => 
            {
                options.DefaultAuthenticateScheme = JwtBearerDefaults.AuthenticationScheme;
                options.DefaultChallengeScheme = JwtBearerDefaults.AuthenticationScheme;
                options.DefaultScheme = JwtBearerDefaults.AuthenticationScheme;
            }).AddJwtBearer(options => 
            {
                var secret = builder.Configuration["Jwt:Secret"];
                var issuer = builder.Configuration["Jwt:ValidIssuer"];
                var audience = builder.Configuration["Jwt:ValidAudiences"];
                if(secret is null || issuer is null || audience is null)
                {
                    throw new ApplicationException("Jwt is not set in the configuration");
                }
                options.SaveToken = true;
                options.RequireHttpsMetadata = false;
                options.TokenValidationParameters = new TokenValidationParameters()
                {
                    ValidateIssuer = true,
                    ValidIssuer = issuer,
                    ValidateAudience = true,
                    ValidAudience = audience,
                    IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(secret))
                };
                options.Events = new JwtBearerEvents
                {
                    OnMessageReceived = context =>
                    {
                        var accessToken = context.Request.Query["access_token"];
                        var path = context.HttpContext.Request.Path;
                        if (!string.IsNullOrEmpty(accessToken) && path.StartsWithSegments("/hubs/notifications"))
                        {
                            context.Token = accessToken;
                        }
                        return Task.CompletedTask;
                    }
                };
            });
            
            var app = builder.Build();
            
            // Apply migrations and ensure roles & initial admin account exist in the database
            using (var scope = app.Services.CreateScope())
            {
                var dbContext = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
                await dbContext.Database.MigrateAsync();
                var seedingService = scope.ServiceProvider.GetRequiredService<SeedingServices>();
                await seedingService.SeedingRolesAsync();
                await seedingService.SeedAdminUserAsync();
            }
            
            // Configure the HTTP request pipeline.
            var webRoot = app.Environment.WebRootPath ?? Path.Combine(app.Environment.ContentRootPath, "wwwroot");
            var hasWebBundle = File.Exists(Path.Combine(webRoot, "index.html"));
            if (app.Environment.IsDevelopment())
            {
                app.UseSwagger();
                app.UseSwaggerUI();
                if (!hasWebBundle)
                {
                    app.MapGet("/", () => Results.Redirect("/swagger")).ExcludeFromDescription();
                }
            }
            else if (builder.Configuration.GetValue("HttpsRedirection:Enabled", false))
            {
                app.UseHttpsRedirection();
            }

            if (hasWebBundle)
            {
                var contentTypes = new FileExtensionContentTypeProvider();
                contentTypes.Mappings[".apk"] = "application/vnd.android.package-archive";
                contentTypes.Mappings[".webmanifest"] = "application/manifest+json";
                app.UseDefaultFiles();
                app.UseStaticFiles(new StaticFileOptions
                {
                    ContentTypeProvider = contentTypes
                });
            }

            app.UseCors("SamaritanWeb");

            app.UseAuthentication();

            app.UseAuthorization();

            app.MapControllers();
            app.MapHub<NotificationHub>("/hubs/notifications");

            if (hasWebBundle)
            {
                app.MapFallbackToFile("index.html");
            }

            app.Run();
        }
    }
}
