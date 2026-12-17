using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using SamaritanAPI.Authentication;
using SamaritanAPI.Models;
using SamaritanAPI.Models.DTOs;
using SamaritanAPI.Repositories;
using SamaritanAPI.Repositories.Interfaces;

namespace SamaritanAPI.Controllers
{
    [Authorize]
    [ApiController]
    [Route("api/[controller]")]
    public class NotificationController : ControllerBase
    {
        private readonly INotificationRepository notificationRepository;
        private readonly UserManager<AppUser> userManager;
        private readonly IRequestRepository requestRepository;

        public NotificationController(INotificationRepository notificationRepository, 
            UserManager<AppUser> userManager,
            IRequestRepository requestRepository)
        {
            this.userManager = userManager;
            this.requestRepository = requestRepository;
            this.notificationRepository = notificationRepository;
        }

        private bool IsOwnerOrAdmin(string targetUserId)
        {
            var currentUserId = User.FindFirstValue(ClaimTypes.NameIdentifier);
            return User.IsInRole(AppRoles.Administrator)
                || (!string.IsNullOrEmpty(currentUserId) && string.Equals(currentUserId, targetUserId, StringComparison.Ordinal));
        }

        [HttpGet("me")]
        public async Task<IActionResult> GetMyNotifications()
        {
            var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
            if (string.IsNullOrEmpty(userId))
                return Unauthorized();
            var notifications = await notificationRepository.GetUserNotifications(userId) ?? Enumerable.Empty<Notification>();
            var ordered = notifications
                .OrderByDescending(n => n.SentAt)
                .ThenByDescending(n => n.Id)
                .Select(n => new { n.Id, n.UserId, n.Title, n.Body, n.IsRead, n.SentAt });
            return Ok(ordered);
        }

        [HttpPut("{id}/read")]
        public async Task<IActionResult> MarkAsRead(int id)
        {
            var notification = await notificationRepository.GetNotificationById(id);
            if (notification is null)
                return NotFound();
            if (!IsOwnerOrAdmin(notification.UserId))
                return Forbid();
            notification.IsRead = true;
            await notificationRepository.UpdateNotification(notification);
            return Ok();
        }

        [HttpPut("read-all")]
        public async Task<IActionResult> MarkAllAsRead()
        {
            var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
            if (string.IsNullOrEmpty(userId))
                return Unauthorized();
            var notifications = await notificationRepository.GetUserNotifications(userId);
            if (notifications is not null)
            {
                foreach (var item in notifications.Where(n => !n.IsRead))
                {
                    item.IsRead = true;
                    await notificationRepository.UpdateNotification(item);
                }
            }
            return Ok();
        }

        [HttpPost("test")]
        public async Task<IActionResult> SendTestNotification([FromBody] NotificationDto? payload = null)
        {
            var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
            if (string.IsNullOrEmpty(userId))
                return Unauthorized();
            var title = string.IsNullOrWhiteSpace(payload?.title) ? "Samaritan Alert" : payload.title;
            var body = string.IsNullOrWhiteSpace(payload?.body)
                ? $"Mobile notifications are connected ({DateTime.UtcNow:HH:mm:ss} UTC)."
                : payload.body;
            await notificationRepository.SendNotification(userId, title, body);
            return Ok();
        }

        [HttpGet("user/{userId}")]
        public async Task<IActionResult> GetUserNotifications(string userId)
        {
            if (!IsOwnerOrAdmin(userId))
                return Forbid();
            var notifications = await notificationRepository.GetUserNotifications(userId);
            if (notifications is null)
            {
                return NotFound();
            }
            return Ok(notifications);
        }

        [HttpGet("{Id}")]
        public async Task<IActionResult> GetNotificationById(int Id)
        {
            var notification = await notificationRepository.GetNotificationById(Id);
            if (notification is null)
            {
                return NotFound();
            }
            if (!IsOwnerOrAdmin(notification.UserId))
                return Forbid();
            return Ok(notification);
        }

        [Authorize(Roles = $"{AppRoles.Administrator},{AppRoles.SubLeader}")]
        [HttpPost]
        public async Task<IActionResult> CreateNotification([FromBody] Notification notification)
        {
            if (!ModelState.IsValid)
            {
                ModelState.AddModelError("","Invalid Format!");
                return BadRequest(ModelState);
            }
            await notificationRepository.CreateNotification(notification);
            return CreatedAtAction(nameof(GetNotificationById), new { id = notification.Id }, notification);
        }

        [HttpPut("id")]
        public async Task<IActionResult> UpdateNotification(int id, [FromBody] Notification notification)
        {
            if (!ModelState.IsValid)
            {
                ModelState.AddModelError("","Invalid Format!");
                return BadRequest(ModelState);
            }
            var existingNotification = await notificationRepository.GetNotificationById(id);
            if(existingNotification is null)
                return NotFound();
            if (!IsOwnerOrAdmin(existingNotification.UserId))
                return Forbid();
            await notificationRepository.UpdateNotification(notification);
            return Ok();
        }

        [HttpDelete("{notificationId}")]
        public async Task<IActionResult> DeleteNotification(int notificationId)
        {
            var notification = await notificationRepository.GetNotificationById(notificationId);
            if (notification is null)
            {
                return NotFound();
            }
            if (!IsOwnerOrAdmin(notification.UserId))
                return Forbid();
            await notificationRepository.DeleteNotification(notificationId);
            return Ok();
        }

        [Authorize(Roles = $"{AppRoles.Administrator},{AppRoles.SubLeader}")]
        [HttpPost("send/{userId}")]
        public async Task<IActionResult> SendNotification(string userId, [FromBody] NotificationDto notification)
        {
            string title = notification.title;
            string body = notification.body;
            if (!ModelState.IsValid)
            {
                return BadRequest();
            }
            var user = await userManager.FindByIdAsync(userId);
            if (user is null)
                return NotFound();
            await notificationRepository.SendNotification(userId, title, body);
            return Ok();
        }

        [Authorize(Roles = $"{AppRoles.Administrator},{AppRoles.SubLeader}")]
        [HttpPut("notify-all/{requestId}")]
        public async Task<IActionResult> NotifyAll(int requestId, [FromBody] NotificationDto notification)
        {
            string title = notification.title;
            string body = notification.body;
            if (!ModelState.IsValid)
            {
                return BadRequest();
            }
            var request = await requestRepository.GetRequest(requestId);
            if (request is null)
                return NotFound();
            await notificationRepository.NotifyAll(request.Id, title, body);
            return Ok();
        }
        
    }
}
