using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using SamaritanAPI.Authentication;

namespace SamaritanAPI.Controllers
{
    [Authorize(Roles =$"{AppRoles.Administrator}")]
    [ApiController]
    [Route("api/[controller]")]
    public class AccountController : ControllerBase
    {
        private readonly UserManager<AppUser> userManger;
        private readonly IConfiguration configuration;

        public AccountController(UserManager<AppUser> userManger
            ,IConfiguration configuration)
        {
            this.configuration = configuration;
            this.userManger = userManger;
        }

        private static readonly HashSet<string> ValidRoles = new(StringComparer.Ordinal)
        {
            AppRoles.Administrator,
            AppRoles.SubLeader,
            AppRoles.ServantDialler
        };

        [HttpGet("users")]
        public async Task<IActionResult> GetUsers()
        {
            var users = await userManger.Users
                .OrderBy(u => u.FullName)
                .Select(u => new
                {
                    id = u.Id,
                    fullName = u.FullName,
                    userName = u.UserName,
                    email = u.Email,
                    phoneNumber = u.PhoneNumber,
                    role = u.Role,
                    status = u.Status
                })
                .ToListAsync();
            return Ok(users);
        }

        [HttpPost("register")]
        public async Task<IActionResult> Register([FromBody] AddOrUpdateAppUserModel model)
        {
            if (ModelState.IsValid)
            {
                if (!ValidRoles.Contains(model.Role))
                {
                    ModelState.AddModelError("Role", "Invalid role. Choose Administrator, SubLeader, or ServantDialler.");
                    return BadRequest(ModelState);
                }

                var existingUser = await userManger.FindByNameAsync(model.UserName);
                if (existingUser != null)
                {
                    ModelState.AddModelError("UserName", "Username is already taken.");
                    return BadRequest(ModelState);
                }

                // Create a new user
                var user = new AppUser()
                {
                    UserName = model.UserName,
                    FullName = model.FullName,
                    PhoneNumber = model.PhoneNumber,
                    Email = model.Email,
                    Role = model.Role,
                    Status = Status.Offline,
                    SecurityStamp = Guid.NewGuid().ToString()
                };
                var userResult = await userManger.CreateAsync(user, model.Password);
                if (!userResult.Succeeded)
                {
                    foreach (var error in userResult.Errors)
                        ModelState.AddModelError("", error.Description);
                    return BadRequest(ModelState);
                }

                var roleResult = await userManger.AddToRoleAsync(user, model.Role);
                if (roleResult.Succeeded)
                {
                    var token = await GenerateToken(model.UserName, user);
                    return Ok(new
                    {
                        token,
                        user = new
                        {
                            id = user.Id,
                            fullName = user.FullName,
                            userName = user.UserName,
                            email = user.Email,
                            phoneNumber = user.PhoneNumber,
                            role = user.Role,
                            status = user.Status
                        }
                    });
                }

                await userManger.DeleteAsync(user);
                foreach (var error in roleResult.Errors)
                    ModelState.AddModelError("", error.Description);
            }
            return BadRequest(ModelState);
        }

        [AllowAnonymous]
        [HttpPost("login")]
        public async Task<IActionResult> Login([FromBody] LoginModel model)
        {
            if(ModelState.IsValid)
            {
                var user = await userManger.FindByNameAsync(model.UserName);
                if(user != null)
                {
                    if(await userManger.CheckPasswordAsync(user, model.Password))
                    {
                        var token = await GenerateToken(model.UserName, user);
                        return Ok(new { token });
                    }
                }
                //If user is not found, display error message
                ModelState.AddModelError("","Invalid UserName Or Password!");
            }
            return BadRequest(ModelState);
        }

        private async Task<string?> GenerateToken(string userName, AppUser user)
        {
            var secret = configuration["Jwt:Secret"];
            var issuer = configuration["Jwt:ValidIssuer"];
            var audience = configuration["Jwt:ValidAudiences"];
            
            if(secret is null || issuer is null || audience is null)
                throw new ApplicationException("Jwt is not set in the configuration");
            
            var signingKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(secret));
            var tokenHandler = new JwtSecurityTokenHandler();
            var userRoles = await userManger.GetRolesAsync(user);
            var claims = new List<Claim>
            {
                new(ClaimTypes.NameIdentifier, user.Id),
                new(ClaimTypes.Name, userName)
            };
            claims.AddRange(userRoles.Select(role => new Claim(ClaimTypes.Role, role)));
            var tokenDescriptor = new SecurityTokenDescriptor
            {
                Subject = new ClaimsIdentity(claims),
                Expires = DateTime.UtcNow.AddDays(1),
                Issuer = issuer,
                Audience = audience,
                SigningCredentials = new SigningCredentials(signingKey, SecurityAlgorithms.HmacSha256Signature)
            };
            var securityToken = tokenHandler.CreateToken(tokenDescriptor);
            var token = tokenHandler.WriteToken(securityToken);
            return token;
        }
    }
}
