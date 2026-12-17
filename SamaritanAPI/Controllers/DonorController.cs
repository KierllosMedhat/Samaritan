using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SamaritanAPI.Authentication;
using SamaritanAPI.Models;
using SamaritanAPI.Models.DTOs;
using SamaritanAPI.Repositories.Interfaces;
using SamaritanAPI.Services;

namespace SamaritanAPI.Controllers
{
    [Authorize]
    [ApiController]
    [Route("api/[controller]")]
    public class DonorController : ControllerBase
    {
        private static readonly string[] AllowedImportExtensions = [".xlsx", ".xls", ".csv"];
        private readonly IDonorRepository donorRepository;
        private readonly DonorExcelImportService importService;

        public DonorController(IDonorRepository donorRepository, DonorExcelImportService importService)
        {
            this.donorRepository = donorRepository;
            this.importService = importService;
        }

        [HttpGet]
        public async Task<IActionResult> GetDonors()
        {
            var donors = await donorRepository.GetDonors();
            if (donors == null)
                return NotFound();
            return Ok(donors);
        }

        [HttpGet("{id}")]
        public async Task<IActionResult> GetDonorById(int id)
        {
            var donor = await donorRepository.GetDonorById(id);
            if (donor == null)
                return NotFound();
            return Ok(donor);
        }

        [HttpPost]
        public async Task<IActionResult> CreateDonor([FromBody] Donor donor)
        {
            if(ModelState.IsValid)
            {
                await donorRepository.CreateDonor(donor);
                return CreatedAtAction(nameof(GetDonorById), new { id = donor.Id }, donor);
            }
            ModelState.AddModelError("","Invalid Format!");
            return BadRequest(ModelState);
        }

        [HttpPut("{id}")]
        public async Task<IActionResult> UpdateDonor(int id, [FromBody] Donor donor)
        {
            if(ModelState.IsValid)
            {
                var existingDonor = await donorRepository.GetDonorById(id);
                if (id != donor.Id || existingDonor == null)
                    return BadRequest();
                await donorRepository.UpdateDonor(donor);
                return Ok();
            }
            ModelState.AddModelError("","Invalid Format!");
            return BadRequest(ModelState);
        }

        [Authorize(Roles = AppRoles.Administrator)]
        [HttpDelete("{id}")]
        public async Task<IActionResult> DeleteDonor(int id)
        {
            var donor = await donorRepository.GetDonorById(id);
            if (donor == null)
                return NotFound();
            await donorRepository.DeleteDonor(id);
            return Ok();
        }

        [HttpPost("import/preview")]
        [Authorize(Roles = "Administrator")]
        [RequestSizeLimit(15 * 1024 * 1024)]
        public async Task<IActionResult> PreviewExcelImport(
            IFormFile? file,
            [FromForm] string? sheetName = null,
            [FromForm] string? columnMappings = null)
        {
            if (file == null || file.Length == 0)
                return BadRequest(new { file = new[] { "Please choose an Excel (.xlsx, .xls) or CSV file." } });

            var ext = Path.GetExtension(file.FileName).ToLowerInvariant();
            if (!AllowedImportExtensions.Contains(ext))
                return BadRequest(new { file = new[] { "Unsupported file type. Please upload .xlsx, .xls, or .csv." } });

            Dictionary<int, string>? mappings = null;
            if (!string.IsNullOrWhiteSpace(columnMappings))
            {
                try
                {
                    var raw = JsonSerializer.Deserialize<Dictionary<string, string>>(columnMappings);
                    if (raw != null)
                    {
                        mappings = new Dictionary<int, string>();
                        foreach (var kv in raw)
                        {
                            if (int.TryParse(kv.Key, out var colIndex))
                                mappings[colIndex] = kv.Value;
                        }
                    }
                }
                catch
                {
                    return BadRequest(new { columnMappings = new[] { "Invalid column mapping payload." } });
                }
            }

            try
            {
                using var stream = file.OpenReadStream();
                var preview = await importService.AnalyzeAsync(stream, file.FileName, sheetName, mappings);
                return Ok(preview);
            }
            catch (Exception ex)
            {
                return BadRequest(new { file = new[] { $"Could not read spreadsheet: {ex.Message}" } });
            }
        }

        [HttpPost("import/commit")]
        [Authorize(Roles = "Administrator")]
        public async Task<IActionResult> CommitExcelImport([FromBody] DonorImportCommitRequestDto request)
        {
            if (request == null || request.Rows == null || request.Rows.Count == 0)
                return BadRequest(new { rows = new[] { "No donor rows selected for import." } });

            var result = await importService.CommitAsync(request);
            return Ok(result);
        }

        [HttpGet("import/template")]
        [Authorize(Roles = "Administrator")]
        public IActionResult DownloadImportTemplate()
        {
            var bytes = importService.GenerateSampleTemplateCsv();
            return File(bytes, "text/csv; charset=utf-8", "samaritan-donors-template.csv");
        }
    }
}
