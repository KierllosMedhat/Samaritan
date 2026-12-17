using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using SamaritanAPI.Authentication;
using SamaritanAPI.Data;
using SamaritanAPI.Models;
using SamaritanAPI.Models.Types;
using SamaritanAPI.Repositories.Interfaces;

namespace SamaritanAPI.Repositories
{
    public class RequestRepository : IRequestRepository
    {
        private readonly ApplicationDbContext context;
        private readonly UserManager<AppUser> userManager;
        private readonly INotificationRepository notificationRepository;
        private readonly IHttpContextAccessor httpContextAccessor;
        public RequestRepository(ApplicationDbContext context,
            UserManager<AppUser> userManager,
            INotificationRepository notificationRepository,
            IHttpContextAccessor httpContextAccessor)
        {
            this.notificationRepository = notificationRepository;
            this.context = context;
            this.userManager = userManager;
            this.httpContextAccessor = httpContextAccessor;
        }
        private string CurrentActor()
            => httpContextAccessor.HttpContext?.User?.Identity?.Name ?? "System";
        private Task<AppUser?> FindAdminAsync()
            => context.Users.FirstOrDefaultAsync(u => u.Role == AppRoles.Administrator);
        public async Task<IEnumerable<Request>> GetAllRequests()
            => await context.Requests.ToListAsync();
        public async Task<Request?> GetRequest(int requestId)
        {
            var request = await context.Requests.FirstOrDefaultAsync(req => req.Id == requestId);
            if(request is null) return null;
            return request;
        }
        public async Task<bool> CreateRequest(Request request)
        {
            try
            {
                // Reuse the tracked patient; inserting the client navigation graph would
                // otherwise attempt to insert an existing identity row a second time.
                var patient = await context.Patients.FindAsync(request.PatientId);
                if (patient is null || !await context.Donors.AnyAsync(d => d.Id == request.DonorId)
                    || !await context.ServantCompanions.AnyAsync(c => c.Id == request.ServantCompanionId))
                    return false;
                request.Patient = patient;
                request.Donor = null;
                request.ServantCompanion = null;
                request.Diallers.Clear();
                request.Subleaders.Clear();
                request.RequestStatus = RequestStatus.Pending;
                await context.Requests.AddAsync(request);
                await context.SaveChangesAsync();
                var admin = await FindAdminAsync();
                if (admin is not null)
                    await notificationRepository.SendNotification(admin.Id, $"{request.Id}: Request Created", $"Request {request.Id} Successfully Created at {DateTime.UtcNow}");
                await UpdateTimelineAsync(request.Id, "Request Created");
                return true;
            }
            catch (System.Exception)
            {
                return false;
            }
        }
        public async Task<bool> DeleteRequest(int requestId)
        {
            var request = await context.Requests.FirstOrDefaultAsync(req => req.Id == requestId);
            if (request == null)
                return false;
            try
            {
                context.Requests.Remove(request);
                await context.SaveChangesAsync();
                var admin = await FindAdminAsync();
                if (admin is not null)
                    await notificationRepository.SendNotification(admin.Id, $"{requestId}: Request Deleted", $"Request {request.Id} Was Deleted at {DateTime.UtcNow}");
                return true;
            }
            catch (System.Exception)
            {
                return false;
            }
        }
        public async Task<bool> UpdateRequest(Request request)
        {
            var req = await context.Requests.FirstOrDefaultAsync(r => r.Id == request.Id);
            if (req is null)
                return false;
            try
            {
                context.Entry(req).CurrentValues.SetValues(request);
                await context.SaveChangesAsync();
                return true;
            }
            catch (System.Exception)
            {
                return false;
            }
        }

        public async Task<bool> UpdateTimelineAsync(int requestId, string action)
        {
            var request = await context.Requests.FindAsync(requestId);
            if (request is null) return false;

            // append new action to the timeline
            request.Timeline += $"[{DateTime.UtcNow:yyyy-MM-dd HH:mm:ss} UTC] {action} by: {CurrentActor()}\n";
            await context.SaveChangesAsync();
            return true;
        }
        public async Task<bool> AssignSubleader(int requestId, string subleaderId)
        {
            var request = await context.Requests.Include(r => r.Subleaders).FirstOrDefaultAsync(r => r.Id == requestId);
            if (request is null)
                return false;
            var leader = await context.Users.FindAsync(subleaderId) ?? await userManager.FindByNameAsync(subleaderId);
            if(leader == null)
                return false;
            if (!request.Subleaders.Any(u => u.Id == leader.Id))
                request.Subleaders.Add(leader);
            request.RequestStatus = RequestStatus.SubleaderAssigned;
            context.Requests.Update(request);
            await context.SaveChangesAsync();
            await UpdateTimelineAsync(requestId, $"Subleader ({leader.UserName ?? leader.Id}) assigned to Request.");
            await notificationRepository.SendNotification(leader.Id, $"New Request: {requestId}", $"You've been assigned to request {requestId} at {DateTime.UtcNow}");
            return true;
        }
        public async Task<bool> AssignDialler(int requestId, string diallerId)
        {
            var request = await context.Requests.Include(r => r.Diallers).FirstOrDefaultAsync(r => r.Id == requestId);
            if (request is null)
                return false;
            var dialler = await context.Users.FindAsync(diallerId) ?? await userManager.FindByNameAsync(diallerId);
            if(dialler is null)
                return false;
            if (!request.Diallers.Any(u => u.Id == dialler.Id))
                request.Diallers.Add(dialler);
            request.RequestStatus = RequestStatus.DiallerAssigned;
            context.Requests.Update(request);
            await context.SaveChangesAsync();
            await UpdateTimelineAsync(requestId, $"Dialler ({dialler.UserName ?? dialler.Id}) assigned to Request.");
            await notificationRepository.SendNotification(dialler.Id, $"New Request: {requestId}", $"You've been assigned to request {requestId} at {DateTime.UtcNow}");
            return true;
        }
        public async Task<bool> RaiseNoDiallerFound(int requestId)
        {
            var req = await context.Requests.FirstOrDefaultAsync(r => r.Id == requestId);
            if(req is null)
                return false;
            req.RequestStatus = RequestStatus.NoDiallerFound;
            context.Requests.Update(req);
            await context.SaveChangesAsync();
            await UpdateTimelineAsync(requestId, $"Raised No Diallers Found!");
            var admin = await FindAdminAsync();
            if (admin is not null)
                await notificationRepository.SendNotification(admin.Id, $"{requestId}: No Diallers Found", $"No Diallers were found for the request {requestId}, at {DateTime.UtcNow}");
            return true;
        }
        public async Task<bool> AssignDonor(int requestId, int donorId)
        {
            var request = await context.Requests.FindAsync(requestId);
            if(request is null)
                return false;
            var donor = await context.Donors.FindAsync(donorId);
            if(donor is null)
                return false;
            request.DonorId = donorId;
            request.Donor = donor;
            request.RequestStatus = RequestStatus.DonorAssigned;
            context.Requests.Update(request);
            await context.SaveChangesAsync();
            await UpdateTimelineAsync(requestId, $"Donor ({donorId}) assigned to Request");
            await notificationRepository.NotifyAll(requestId, $"{requestId}: Donor Assigned", $"Donor {donorId}, was assigned to request {requestId} at {DateTime.UtcNow}");
            return true;
        }
        public async Task<bool> RaiseNoDonorFound(int requestId)
        {
            var request = await context.Requests.FindAsync(requestId);
            if(request is null)
                return false;
            request.RequestStatus = RequestStatus.NoDonorFound;
            context.Requests.Update(request);
            await context.SaveChangesAsync();
            await UpdateTimelineAsync(requestId, $"Raised No Donors Found!");
            await notificationRepository.NotifySubleaders(requestId, $"{requestId}:No Donor Found", $"No Donor Was Found By Dialler {CurrentActor()} at {DateTime.UtcNow}");
            return true;
        }
        public async Task<bool> CloseRequest(int requestId)
        {
            var request = await context.Requests.FirstOrDefaultAsync(req => req.Id == requestId);
            if(request is null)
                return false;
            request.RequestStatus = RequestStatus.Completed;
            context.Requests.Update(request);
            await context.SaveChangesAsync();
            await UpdateTimelineAsync(requestId, $"Request Closed!");
            await notificationRepository.NotifyAll(requestId, $"{requestId}: Request Closed",$"{requestId} closed at {DateTime.UtcNow}");
            return true;
        }
        public async Task<RequestStatus?> GetRequestStatus(int requestId)
        {
            var request = await context.Requests.FirstOrDefaultAsync(req => req.Id == requestId);
            if(request is null)
                return null;
            return request.RequestStatus;
        }
    }
}
