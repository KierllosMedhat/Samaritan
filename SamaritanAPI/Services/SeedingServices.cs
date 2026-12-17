using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Identity;
using SamaritanAPI.Authentication;

namespace SamaritanAPI.Services
{
    public class SeedingServices
    {
        private readonly IServiceScopeFactory _scopeFactory;

        public SeedingServices(IServiceScopeFactory scopeFactory)
        {
            _scopeFactory = scopeFactory;
        }
        public async Task SeedingRolesAsync()
        {
            using (var serviceScope = _scopeFactory.CreateScope())
            {
                var _services = serviceScope.ServiceProvider;
                var roleManager = _services.GetRequiredService<RoleManager<IdentityRole>>();
                if(!await roleManager.RoleExistsAsync(AppRoles.Administrator))
                    await roleManager.CreateAsync(new IdentityRole(AppRoles.Administrator));
                if(!await roleManager.RoleExistsAsync(AppRoles.SubLeader))
                    await roleManager.CreateAsync(new IdentityRole(AppRoles.SubLeader));
                if(!await roleManager.RoleExistsAsync(AppRoles.ServantDialler))
                    await roleManager.CreateAsync(new IdentityRole(AppRoles.ServantDialler));
            }
        }

        public async Task SeedAdminUserAsync()
        {
            using (var serviceScope = _scopeFactory.CreateScope())
            {
                var services = serviceScope.ServiceProvider;
                var userManager = services.GetRequiredService<UserManager<AppUser>>();
                var configuration = services.GetRequiredService<IConfiguration>();

                var existingAdmins = await userManager.GetUsersInRoleAsync(AppRoles.Administrator);
                if (existingAdmins.Any())
                    return;

                var userName = configuration["SeedAdmin:UserName"] ?? "admin";
                var existingUser = await userManager.FindByNameAsync(userName);
                if (existingUser is not null)
                {
                    if (!await userManager.IsInRoleAsync(existingUser, AppRoles.Administrator))
                        await userManager.AddToRoleAsync(existingUser, AppRoles.Administrator);
                    return;
                }

                var admin = new AppUser
                {
                    UserName = userName,
                    FullName = configuration["SeedAdmin:FullName"] ?? "Samaritan Administrator",
                    Email = configuration["SeedAdmin:Email"] ?? "admin@samaritan.local",
                    PhoneNumber = configuration["SeedAdmin:PhoneNumber"] ?? "01000000000",
                    Role = AppRoles.Administrator,
                    Status = Status.Offline,
                    SecurityStamp = Guid.NewGuid().ToString()
                };

                var password = configuration["SeedAdmin:Password"] ?? "Admin@123";
                var createResult = await userManager.CreateAsync(admin, password);
                if (createResult.Succeeded)
                {
                    await userManager.AddToRoleAsync(admin, AppRoles.Administrator);
                }
            }
        }
    }
}