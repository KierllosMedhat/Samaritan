namespace SamaritanAPI.Models.DTOs
{
    public class DetectedColumnDto
    {
        public int Index { get; set; }
        public string Letter { get; set; } = string.Empty;
        public string Header { get; set; } = string.Empty;
        public List<string> SampleValues { get; set; } = new();
        public string MappedField { get; set; } = "ignore";
        public string Confidence { get; set; } = "none"; // high | medium | low | manual | none
        public string Reason { get; set; } = string.Empty;
    }

    public class DonorImportRowPreviewDto
    {
        public int RowNumber { get; set; }
        public string Name { get; set; } = string.Empty;
        public string PhoneNumber { get; set; } = string.Empty;
        public int? BloodGroup { get; set; }
        public int? Age { get; set; }
        public int Gender { get; set; }
        public string? LastDonationDate { get; set; }
        public string Availability { get; set; } = string.Empty;
        public string? NoteText { get; set; }
        public string Status { get; set; } = "ready"; // ready | autofixed | duplicate | error
        public bool Selected { get; set; }
        public List<string> AutoFixes { get; set; } = new();
        public List<string> Warnings { get; set; } = new();
        public List<string> Errors { get; set; } = new();
        public string DuplicateType { get; set; } = "none"; // none | database | inFile
        public int? ExistingDonorId { get; set; }
        public string? ExistingDonorName { get; set; }
    }

    public class DonorImportSummaryDto
    {
        public int TotalRows { get; set; }
        public int ReadyCount { get; set; }
        public int AutoFixedCount { get; set; }
        public int DuplicateCount { get; set; }
        public int ErrorCount { get; set; }
    }

    public class DonorImportPreviewResponseDto
    {
        public string FileName { get; set; } = string.Empty;
        public List<string> Sheets { get; set; } = new();
        public string SelectedSheet { get; set; } = string.Empty;
        public int HeaderRowNumber { get; set; }
        public List<DetectedColumnDto> Columns { get; set; } = new();
        public DonorImportSummaryDto Summary { get; set; } = new();
        public List<DonorImportRowPreviewDto> Rows { get; set; } = new();
    }

    public class DonorImportCommitRowDto
    {
        public int RowNumber { get; set; }
        public string Name { get; set; } = string.Empty;
        public string PhoneNumber { get; set; } = string.Empty;
        public int BloodGroup { get; set; }
        public int Age { get; set; }
        public int Gender { get; set; }
        public string? LastDonationDate { get; set; }
        public string? Availability { get; set; }
        public string? NoteText { get; set; }
    }

    public class DonorImportCommitRequestDto
    {
        public string DuplicateStrategy { get; set; } = "skip"; // skip | update
        public bool AttachNotes { get; set; } = true;
        public List<DonorImportCommitRowDto> Rows { get; set; } = new();
    }

    public class DonorImportFailureDto
    {
        public int RowNumber { get; set; }
        public string Name { get; set; } = string.Empty;
        public string Reason { get; set; } = string.Empty;
    }

    public class DonorImportCommitResultDto
    {
        public int Created { get; set; }
        public int Updated { get; set; }
        public int Skipped { get; set; }
        public int Failed { get; set; }
        public int NotesCreated { get; set; }
        public List<DonorImportFailureDto> Failures { get; set; } = new();
    }
}
