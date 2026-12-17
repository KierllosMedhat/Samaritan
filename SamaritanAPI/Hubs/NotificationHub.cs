using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;

namespace SamaritanAPI.Hubs
{
    [Authorize]
    public class NotificationHub : Hub
    {
    }
}
