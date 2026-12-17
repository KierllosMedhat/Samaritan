using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;
using ExcelDataReader;
using Microsoft.EntityFrameworkCore;
using SamaritanAPI.Data;
using SamaritanAPI.Models;
using SamaritanAPI.Models.DTOs;
using SamaritanAPI.Models.Types;

namespace SamaritanAPI.Services
{
    public class DonorExcelImportService
    {
        private readonly ApplicationDbContext _db;

        static DonorExcelImportService()
        {
            Encoding.RegisterProvider(CodePagesEncodingProvider.Instance);
        }

        public DonorExcelImportService(ApplicationDbContext db)
        {
            _db = db;
        }

        private record SheetMatrix(string Name, List<object?[]> Rows);
        private record ExistingDonorRef(int Id, string Name, string PhoneNumber, BloodGroup BloodGroup);

        private static readonly string[] ValidFields =
        [
            "name", "phone", "altPhone", "bloodGroup", "ageOrBirth",
            "gender", "lastDonationDate", "availability", "notes", "ignore"
        ];

        private static readonly HashSet<string> CommonFemaleNames = new(StringComparer.OrdinalIgnoreCase)
        {
            // Egyptian / Coptic / Arabic female first names (normalized Arabic + English transliterations)
            "مريم", "مارينا", "ماريان", "ماري", "ميري", "ميرنا", "مونيكا", "ايريني", "يوستينا",
            "ساره", "سارة", "ساندرا", "نانسي", "دينا", "رنا", "نرمين", "سلمي", "هبه", "ندي",
            "نهي", "مي", "ايه", "امل", "منال", "رشا", "نيفين", "مها", "بسنت", "ياسمين",
            "فاطمه", "عائشه", "خديجه", "زينب", "نورهان", "شروق", "تسنيم", "فرح", "لارا",
            "كلارا", "جوليا", "فيفيان", "فيرونيكا", "كاترين", "تريزا", "شيري", "سالي", "هاله",
            "غاده", "دعاء", "اسراء", "شيماء", "اسماء", "هدير", "امنيه", "ايمان", "حنان", "سحر",
            "سميره", "عفاف", "نجلاء", "نسرين", "عبير", "رحاب", "ريهام", "سمر", "لمياء", "انجي",
            "ايناس", "داليا", "لبني", "ليلي", "سعاد", "سلوي", "وفاء", "صفاء", "ولاء", "الاء",
            "رضوي", "مروه", "بوسي", "كارولين", "كرستين", "كريستين", "مارتينا", "باتريسيا",
            "سيلفيا", "دميانه", "ديميانه", "مهرائيل", "برباره", "فيبي", "راشيل", "ايفا", "ايلين",
            "جيسيكا", "نتالي", "ناتالي", "لوسي", "شيرين", "حبيبه", "جني", "ملك", "فريده",
            "تالا", "لينا", "ريماس", "روان", "يمني", "شهد", "رحمه", "بثينه", "هناء", "ثناء",
            "سناء", "رجاء", "علا", "مني", "هدي", "سها", "ناديه", "فاديه", "شاديه", "رانيا",
            "تغريد", "اماني", "تهاني", "مياده", "ميرا", "نورا", "نوران", "هاجر", "خلود", "ميار",
            "ريناد", "لجين", "ريتاج", "ماجي", "مادونا", "بيسان", "كارمن", "ستيفاني", "صوفيا",
            "كريستينا", "جورجينا", "جوستينا", "مارسيل", "مارلين", "مايفن", "ناردين", "نيرمين",
            "ماريز", "سوزان", "فيولا", "لورين", "مريم", "روز", "ريتا", "ساندي", "تقي",
            "mary", "mariam", "marina", "marian", "mirna", "monica", "irene", "eriny", "justina",
            "yostina", "sara", "sarah", "sandra", "nancy", "dina", "rana", "nermeen", "nermin",
            "salma", "heba", "nada", "noha", "mai", "aya", "amal", "manal", "rasha", "neveen",
            "maha", "basant", "yasmin", "yasmine", "fatma", "fatima", "zeinab", "nourhan",
            "clara", "julia", "vivian", "veronica", "catherine", "theresa", "sherry", "sally",
            "hala", "ghada", "esraa", "shimaa", "asmaa", "hadeer", "eman", "hanan", "sahar",
            "christine", "christina", "martina", "sylvia", "demiana", "jessica", "natalie",
            "shereen", "rania", "mira", "nora", "magy", "maggie", "madonna", "caroline", "nardine"
        };

        private static readonly HashSet<string> CommonMaleExceptions = new(StringComparer.OrdinalIgnoreCase)
        {
            "حمزه", "اسامه", "علاء", "بهاء", "ضياء", "صفاءالدين", "عطاء", "حنا", "مينا", "بولا",
            "لوقا", "موسي", "عيسي", "مصطفي", "يحيي", "رضا", "زكريا", "ايليا", "ارميا", "اشعياء",
            "مرتضي", "مجتبي", "مصطفي", "خليفه", "عطيه", "طلعه", "عكاشه", "قتيبه", "عبيده",
            "ابانوب", "بيشوي", "كيرلس", "اندرو", "فادي", "رامي", "هاني", "سامي", "شادي",
            "فخري", "صبري", "مجدي", "وجدي", "فتحي", "يسري", "موريس", "جرجس", "مرقس", "بطرس",
            "يوسف", "مايكل", "استيفن", "ستيفن", "جورج", "باسم", "بسام", "مينا", "بيتر", "مارك",
            "مينا", "توني", "ديفيد", "دانيال", "شريف", "كريم", "احمد", "محمد", "محمود", "علي",
            "عمر", "عمرو", "خالد", "طارق", "وليد", "ياسر", "ايمن", "امير", "عماد", "عادل",
            "ممدوح", "ملاك", "شنوده", "ابرام", "افرام", "فيلوباتير", "كاراس", "يوحنا", "متي",
            "mina", "bola", "hanna", "luka", "mousa", "mostafa", "yehia", "reda", "zakaria",
            "hamza", "osama", "alaa", "bahaa", "michael", "micheal", "stephen", "steven",
            "george", "peter", "mark", "kerolos", "kirollos", "kierllos", "bishoy", "abanoub",
            "andrew", "fady", "ramy", "hany", "samy", "shady", "youssef", "david", "daniel"
        };

        public async Task<DonorImportPreviewResponseDto> AnalyzeAsync(
            Stream fileStream,
            string fileName,
            string? requestedSheet = null,
            Dictionary<int, string>? manualMappings = null)
        {
            var sheets = ReadAllSheets(fileStream, fileName);
            if (sheets.Count == 0)
                throw new InvalidOperationException("The uploaded file contains no readable worksheets.");

            var selectedSheet = !string.IsNullOrWhiteSpace(requestedSheet)
                ? sheets.FirstOrDefault(s => string.Equals(s.Name, requestedSheet, StringComparison.OrdinalIgnoreCase)) ?? sheets[0]
                : sheets.OrderByDescending(s => CountNonEmptyRows(s.Rows)).First();

            var rawRows = selectedSheet.Rows;
            if (rawRows.Count == 0)
                throw new InvalidOperationException($"Worksheet '{selectedSheet.Name}' is empty.");

            var headerRowIndex = DetectHeaderRowIndex(rawRows);
            var maxCols = rawRows.Max(r => r.Length);

            // Keep only columns that have a header or at least one non-empty data value
            var activeColIndices = new List<int>();
            for (var c = 0; c < maxCols; c++)
            {
                var hasAny = false;
                for (var r = headerRowIndex; r < rawRows.Count; r++)
                {
                    if (c < rawRows[r].Length && !string.IsNullOrWhiteSpace(CellToString(rawRows[r][c])))
                    {
                        hasAny = true;
                        break;
                    }
                }
                if (hasAny) activeColIndices.Add(c);
            }

            var headerRow = rawRows[headerRowIndex];
            var dataRows = rawRows.Skip(headerRowIndex + 1).ToList();

            var columns = DetectColumns(activeColIndices, headerRow, dataRows, manualMappings);

            // Build lookup maps
            var existingDonors = await _db.Donors
                .AsNoTracking()
                .Select(d => new ExistingDonorRef(d.Id, d.Name, d.PhoneNumber, d.BloodGroup))
                .ToListAsync();

            var dbByPhone = existingDonors
                .GroupBy(d => DigitsOnly(NormalizeDigits(d.PhoneNumber)))
                .ToDictionary(g => g.Key, g => g.First());

            var dbByNameBlood = existingDonors
                .GroupBy(d => $"{NormalizeArabic(d.Name)}|{(int)d.BloodGroup}")
                .ToDictionary(g => g.Key, g => g.First());

            var seenPhonesInFile = new Dictionary<string, int>();
            var previewRows = new List<DonorImportRowPreviewDto>();

            var colByField = columns
                .Where(c => c.MappedField != "ignore")
                .GroupBy(c => c.MappedField)
                .ToDictionary(g => g.Key, g => g.First());

            var noteColumns = columns
                .Where(c => c.MappedField == "notes")
                .ToList();

            var extraColumns = columns
                .Where(c => c.MappedField == "ignore")
                .ToList();

            for (var i = 0; i < dataRows.Count; i++)
            {
                var excelRowNumber = headerRowIndex + 2 + i; // 1-based Excel row
                var row = dataRows[i];

                // Skip completely blank rows
                if (!activeColIndices.Any(c => c < row.Length && !string.IsNullOrWhiteSpace(CellToString(row[c]))))
                    continue;

                // Skip repeated header rows inside the sheet
                if (IsRepeatedHeaderRow(row, headerRow, activeColIndices))
                    continue;

                var item = ParseRow(
                    excelRowNumber,
                    row,
                    colByField,
                    noteColumns,
                    extraColumns,
                    dbByPhone,
                    dbByNameBlood,
                    seenPhonesInFile);

                previewRows.Add(item);
            }

            var summary = new DonorImportSummaryDto
            {
                TotalRows = previewRows.Count,
                ReadyCount = previewRows.Count(r => r.Status == "ready"),
                AutoFixedCount = previewRows.Count(r => r.Status == "autofixed"),
                DuplicateCount = previewRows.Count(r => r.Status == "duplicate"),
                ErrorCount = previewRows.Count(r => r.Status == "error")
            };

            return new DonorImportPreviewResponseDto
            {
                FileName = fileName,
                Sheets = sheets.Select(s => s.Name).ToList(),
                SelectedSheet = selectedSheet.Name,
                HeaderRowNumber = headerRowIndex + 1,
                Columns = columns,
                Summary = summary,
                Rows = previewRows
            };
        }

        public async Task<DonorImportCommitResultDto> CommitAsync(DonorImportCommitRequestDto request)
        {
            var result = new DonorImportCommitResultDto();
            if (request.Rows == null || request.Rows.Count == 0)
                return result;

            var updateDuplicates = string.Equals(request.DuplicateStrategy, "update", StringComparison.OrdinalIgnoreCase);

            var existingDonors = await _db.Donors
                .Include(d => d.Notes)
                .ToListAsync();

            var byPhone = existingDonors
                .GroupBy(d => DigitsOnly(NormalizeDigits(d.PhoneNumber)))
                .ToDictionary(g => g.Key, g => g.First());

            var processedPhones = new HashSet<string>();
            var now = DateTime.UtcNow;

            foreach (var row in request.Rows)
            {
                var name = CleanText(row.Name);
                var (normalizedPhone, _) = NormalizeSinglePhoneCandidate(row.PhoneNumber);

                if (string.IsNullOrWhiteSpace(name))
                {
                    result.Failed++;
                    result.Failures.Add(new DonorImportFailureDto { RowNumber = row.RowNumber, Name = row.Name, Reason = "Name is required." });
                    continue;
                }

                if (string.IsNullOrEmpty(normalizedPhone) || normalizedPhone.Length != 11)
                {
                    result.Failed++;
                    result.Failures.Add(new DonorImportFailureDto { RowNumber = row.RowNumber, Name = name, Reason = "Phone number must be 11 digits." });
                    continue;
                }

                if (row.BloodGroup < 1 || row.BloodGroup > 8)
                {
                    result.Failed++;
                    result.Failures.Add(new DonorImportFailureDto { RowNumber = row.RowNumber, Name = name, Reason = "Valid blood group is required." });
                    continue;
                }

                if (row.Age < 18 || row.Age > 80)
                {
                    result.Failed++;
                    result.Failures.Add(new DonorImportFailureDto { RowNumber = row.RowNumber, Name = name, Reason = "Age must be between 18 and 80." });
                    continue;
                }

                if (!processedPhones.Add(normalizedPhone))
                {
                    result.Skipped++;
                    continue;
                }

                var gender = row.Gender == 1 ? Gender.F : Gender.M;
                var lastDonation = TryParseDateString(row.LastDonationDate) ?? DateTime.MinValue;
                var availability = TryParseDateString(row.Availability)
                    ?? (lastDonation != DateTime.MinValue
                        ? lastDonation.AddDays(gender == Gender.F ? 120 : 90)
                        : DateTime.Today);

                var noteText = request.AttachNotes ? CleanText(row.NoteText) : string.Empty;

                if (byPhone.TryGetValue(normalizedPhone, out var existing))
                {
                    if (!updateDuplicates)
                    {
                        result.Skipped++;
                        continue;
                    }

                    existing.Name = name;
                    existing.Age = row.Age;
                    existing.Gender = gender;
                    existing.BloodGroup = (BloodGroup)row.BloodGroup;
                    if (lastDonation != DateTime.MinValue)
                        existing.LastDonationDate = lastDonation;
                    existing.Availability = availability;

                    if (!string.IsNullOrWhiteSpace(noteText))
                    {
                        var hasSameNote = existing.Notes?.Any(n => string.Equals(n.NoteText.Trim(), noteText, StringComparison.OrdinalIgnoreCase)) ?? false;
                        if (!hasSameNote)
                        {
                            _db.Notes.Add(new Note
                            {
                                Donor = existing,
                                DonorId = existing.Id,
                                NoteText = noteText,
                                CreatedAt = now,
                                LastModification = now
                            });
                            result.NotesCreated++;
                        }
                    }

                    result.Updated++;
                }
                else
                {
                    var donor = new Donor
                    {
                        Name = name,
                        Age = row.Age,
                        Gender = gender,
                        PhoneNumber = normalizedPhone,
                        BloodGroup = (BloodGroup)row.BloodGroup,
                        LastDonationDate = lastDonation,
                        Availability = availability
                    };

                    _db.Donors.Add(donor);
                    byPhone[normalizedPhone] = donor;

                    if (!string.IsNullOrWhiteSpace(noteText))
                    {
                        _db.Notes.Add(new Note
                        {
                            Donor = donor,
                            NoteText = noteText,
                            CreatedAt = now,
                            LastModification = now
                        });
                        result.NotesCreated++;
                    }

                    result.Created++;
                }
            }

            await _db.SaveChangesAsync();
            return result;
        }

        public byte[] GenerateSampleTemplateCsv()
        {
            var sb = new StringBuilder();
            sb.AppendLine("Name,Phone,BloodGroup,BirthYearOrAge,Gender,LastDonationDate,Availability,Notes");
            sb.AppendLine("Mina Gerges,01201112233,O+,1998,M,2026-06-15,2026-09-13,Available evenings");
            sb.AppendLine("مريم سامي,01098887766,A-,2001,أنثى,,,يفضل التواصل واتساب");
            sb.AppendLine("Bishoy Nader,01155443322,B+,27,Male,,,Maadi");
            var preamble = Encoding.UTF8.GetPreamble();
            var content = Encoding.UTF8.GetBytes(sb.ToString());
            return [.. preamble, .. content];
        }

        // ---- Workbook reading ----

        private static List<SheetMatrix> ReadAllSheets(Stream stream, string fileName)
        {
            var ext = Path.GetExtension(fileName).ToLowerInvariant();
            using var reader = ext == ".csv"
                ? ExcelReaderFactory.CreateCsvReader(stream, new ExcelReaderConfiguration
                {
                    FallbackEncoding = Encoding.UTF8,
                    AutodetectSeparators = [',', ';', '\t', '|']
                })
                : ExcelReaderFactory.CreateReader(stream);

            var sheets = new List<SheetMatrix>();
            do
            {
                var rows = new List<object?[]>();
                while (reader.Read())
                {
                    var values = new object?[reader.FieldCount];
                    for (var i = 0; i < reader.FieldCount; i++)
                        values[i] = reader.GetValue(i);
                    rows.Add(values);
                }
                sheets.Add(new SheetMatrix(string.IsNullOrWhiteSpace(reader.Name) ? $"Sheet{sheets.Count + 1}" : reader.Name, rows));
            } while (reader.NextResult());

            return sheets;
        }

        private static int CountNonEmptyRows(List<object?[]> rows)
            => rows.Count(r => r.Any(v => !string.IsNullOrWhiteSpace(CellToString(v))));

        // ---- Smart Header & Column Detection ----

        private static int DetectHeaderRowIndex(List<object?[]> rows)
        {
            var limit = Math.Min(15, rows.Count);
            var bestRow = 0;
            var bestScore = -1;

            for (var r = 0; r < limit; r++)
            {
                var row = rows[r];
                var score = 0;
                var nonEmptyText = 0;

                foreach (var cell in row)
                {
                    var text = CellToString(cell);
                    if (string.IsNullOrWhiteSpace(text)) continue;
                    if (!Regex.IsMatch(NormalizeDigits(text), @"^\d+(\.\d+)?$"))
                        nonEmptyText++;

                    var (field, confidence, _) = MatchHeaderKeyword(text);
                    if (field != "ignore")
                        score += confidence == "high" ? 10 : 5;
                }

                // Prefer rows with multiple recognized headers
                var totalScore = score + nonEmptyText;
                if (score >= 10 && totalScore > bestScore)
                {
                    bestScore = totalScore;
                    bestRow = r;
                }
            }

            if (bestScore >= 10) return bestRow;

            // Fallback: first non-empty row
            for (var r = 0; r < limit; r++)
            {
                if (rows[r].Any(v => !string.IsNullOrWhiteSpace(CellToString(v))))
                    return r;
            }
            return 0;
        }

        private static List<DetectedColumnDto> DetectColumns(
            List<int> activeColIndices,
            object?[] headerRow,
            List<object?[]> dataRows,
            Dictionary<int, string>? manualMappings)
        {
            var cols = new List<DetectedColumnDto>();
            var usedPrimaryFields = new HashSet<string>();

            // Pass 1: Semantic header matching
            foreach (var colIdx in activeColIndices)
            {
                var header = colIdx < headerRow.Length ? CellToString(headerRow[colIdx]) : string.Empty;
                var samples = dataRows
                    .Select(r => colIdx < r.Length ? CellToString(r[colIdx]) : string.Empty)
                    .Where(s => !string.IsNullOrWhiteSpace(s))
                    .Take(4)
                    .ToList();

                var (field, confidence, reason) = MatchHeaderKeyword(header);

                // Ensure single assignment for core fields (except notes/ignore)
                if (field != "ignore" && field != "notes" && usedPrimaryFields.Contains(field))
                {
                    field = "ignore";
                    confidence = "none";
                    reason = "Extra column (preserved in notes)";
                }
                else if (field != "ignore" && field != "notes")
                {
                    usedPrimaryFields.Add(field);
                }

                cols.Add(new DetectedColumnDto
                {
                    Index = colIdx,
                    Letter = ColumnIndexToLetter(colIdx),
                    Header = string.IsNullOrWhiteSpace(header) ? $"Column {ColumnIndexToLetter(colIdx)}" : header,
                    SampleValues = samples,
                    MappedField = field,
                    Confidence = confidence,
                    Reason = reason
                });
            }

            // Pass 2: Content-based inference for any unmapped essential fields
            var sampleLimit = Math.Min(60, dataRows.Count);
            var sampleRows = dataRows.Take(sampleLimit).ToList();

            InferFieldFromContent(cols, sampleRows, usedPrimaryFields, "bloodGroup",
                val => TryParseBloodGroup(val) != null, 0.55, "Detected blood group patterns in values");

            InferFieldFromContent(cols, sampleRows, usedPrimaryFields, "phone",
                val => NormalizePhoneCell(val).Primary != null, 0.50, "Detected Egyptian/11-digit phone patterns");

            InferFieldFromContent(cols, sampleRows, usedPrimaryFields, "ageOrBirth",
                val => TryParseAgeOrBirthYear(val, out _, out _, out _), 0.50, "Detected birth years or ages in values");

            InferFieldFromContent(cols, sampleRows, usedPrimaryFields, "gender",
                val => TryParseExplicitGender(val) != null, 0.55, "Detected gender tokens in values");

            if (!usedPrimaryFields.Contains("name"))
            {
                var candidate = cols
                    .Where(c => c.MappedField == "ignore" && !IsServantOrMetadataHeader(c.Header))
                    .Select(c => new
                    {
                        Col = c,
                        Score = ScoreNameColumn(c.Index, sampleRows)
                    })
                    .OrderByDescending(x => x.Score)
                    .FirstOrDefault(x => x.Score >= 0.45);

                if (candidate != null)
                {
                    candidate.Col.MappedField = "name";
                    candidate.Col.Confidence = "medium";
                    candidate.Col.Reason = "Inferred donor names from text values";
                    usedPrimaryFields.Add("name");
                }
            }

            // Pass 3: Manual overrides from the admin UI
            if (manualMappings != null && manualMappings.Count > 0)
            {
                var manuallyClaimed = manualMappings
                    .Where(kv => ValidFields.Contains(kv.Value) && kv.Value != "ignore" && kv.Value != "notes")
                    .Select(kv => kv.Value)
                    .ToHashSet();

                foreach (var col in cols)
                {
                    if (manualMappings.TryGetValue(col.Index, out var forced) && ValidFields.Contains(forced))
                    {
                        col.MappedField = forced;
                        col.Confidence = "manual";
                        col.Reason = "Mapped manually";
                    }
                    else if (manuallyClaimed.Contains(col.MappedField))
                    {
                        col.MappedField = "ignore";
                        col.Confidence = "none";
                        col.Reason = "Reassigned manually";
                    }
                }
            }

            return cols;
        }

        private static void InferFieldFromContent(
            List<DetectedColumnDto> cols,
            List<object?[]> sampleRows,
            HashSet<string> usedFields,
            string targetField,
            Func<object?, bool> predicate,
            double minRatio,
            string reason)
        {
            if (usedFields.Contains(targetField)) return;

            DetectedColumnDto? best = null;
            var bestRatio = 0.0;

            foreach (var col in cols.Where(c => c.MappedField == "ignore"))
            {
                var nonEmpty = 0;
                var matched = 0;
                foreach (var row in sampleRows)
                {
                    if (col.Index >= row.Length) continue;
                    var raw = row[col.Index];
                    if (string.IsNullOrWhiteSpace(CellToString(raw))) continue;
                    nonEmpty++;
                    if (predicate(raw)) matched++;
                }

                if (nonEmpty >= 2)
                {
                    var ratio = (double)matched / nonEmpty;
                    if (ratio >= minRatio && ratio > bestRatio)
                    {
                        bestRatio = ratio;
                        best = col;
                    }
                }
            }

            if (best != null)
            {
                best.MappedField = targetField;
                best.Confidence = bestRatio >= 0.8 ? "high" : "medium";
                best.Reason = reason;
                usedFields.Add(targetField);
            }
        }

        private static double ScoreNameColumn(int colIndex, List<object?[]> sampleRows)
        {
            var nonEmpty = 0;
            var looksLikeName = 0;
            foreach (var row in sampleRows)
            {
                if (colIndex >= row.Length) continue;
                var text = CellToString(row[colIndex]);
                if (string.IsNullOrWhiteSpace(text)) continue;
                nonEmpty++;
                var hasDigits = Regex.IsMatch(NormalizeDigits(text), @"\d");
                var wordCount = text.Split(' ', StringSplitOptions.RemoveEmptyEntries).Length;
                if (!hasDigits && text.Length >= 4 && text.Length <= 60 && wordCount >= 2 && TryParseBloodGroup(text) == null)
                    looksLikeName++;
            }
            return nonEmpty >= 2 ? (double)looksLikeName / nonEmpty : 0;
        }

        private static bool IsServantOrMetadataHeader(string header)
        {
            var n = NormalizeHeader(header);
            return n.Contains("خادم") || n.Contains("المتصل") || n.Contains("servant") || n.Contains("dialler") || n.Contains("caller")
                || n.Contains("عنوان") || n.Contains("address") || n.Contains("كليه") || n.Contains("شغل") || n.Contains("job") || n.Contains("faculty");
        }

        private static (string Field, string Confidence, string Reason) MatchHeaderKeyword(string rawHeader)
        {
            if (string.IsNullOrWhiteSpace(rawHeader))
                return ("ignore", "none", "Empty header");

            var n = NormalizeHeader(rawHeader);

            // Explicit exclusions so servant/caller/address/job columns stay as extra notes
            if (n.Contains("خادم") || n.Contains("المتصل") || n.Contains("servant") || n.Contains("dialler") || n.Contains("caller"))
                return ("ignore", "none", "Servant column (preserved in notes)");
            if (n.Contains("صفائح") || n.Contains("platelet"))
                return ("ignore", "none", "Platelet date (preserved in notes)");
            if (n.Contains("عنوان") || n.Contains("address") || n.Contains("كليه") || n.Contains("شغل") || n.Contains("وظيفه") || n.Contains("job") || n.Contains("faculty") || n.Contains("college"))
                return ("ignore", "none", "Extra info (preserved in notes)");

            // Alternate phone before primary phone
            if ((n.Contains("اخر") || n.Contains("بديل") || n.Contains("ثاني") || n.Contains("alt") || n.Contains("other") || n.Contains("second") || n.EndsWith("2"))
                && (n.Contains("رقم") || n.Contains("تليفون") || n.Contains("موبايل") || n.Contains("هاتف") || n.Contains("phone") || n.Contains("mobile") || n.Contains("tel")))
                return ("altPhone", "high", "Matched alternate phone header");

            // Notes
            if (n.Contains("ملاحظ") || n.Contains("note") || n.Contains("comment") || n.Contains("remark"))
                return ("notes", "high", "Matched notes header");

            // Blood group
            if (n.Contains("فصيل") || n.Contains("blood") || n.Contains("فئه الدم") || n == "type" || n == "bg")
                return ("bloodGroup", "high", "Matched blood group header");

            // Next donation / Availability (before last donation)
            if (n.Contains("القادم") || n.Contains("الجاي") || n.Contains("متاح") || n.Contains("اتاحه") || n.Contains("availab") || n.Contains("next donat") || n.Contains("next blood"))
                return ("availability", "high", "Matched availability / next donation header");

            // Last donation date
            if (n.Contains("السابق") || n.Contains("اخر تبرع") || n.Contains("التبرع السابق") || n.Contains("last donat") || n.Contains("previous donat") || n.Contains("last donated"))
                return ("lastDonationDate", "high", "Matched last donation header");

            // Age / Birth year / DOB
            if (n.Contains("مواليد") || n.Contains("ميلاد") || n.Contains("السن") || n.Contains("سن") || n.Contains("عمر") || n.Contains("age") || n.Contains("birth") || n == "dob")
                return ("ageOrBirth", "high", "Matched age / birth year header");

            // Gender (including common typos like "gendre")
            if (n.Contains("نوع") || n.Contains("جنس") || n.Contains("gender") || n.Contains("sex") || HasFuzzyWord(n, "gender", 1))
                return ("gender", "high", "Matched gender header");

            // Primary phone
            if (n.Contains("رقم") || n.Contains("تليفون") || n.Contains("موبايل") || n.Contains("هاتف") || n.Contains("جوال")
                || n.Contains("phone") || n.Contains("mobile") || n.Contains("tel") || n.Contains("whatsapp") || n.Contains("cell")
                || HasFuzzyWord(n, "phone", 1) || HasFuzzyWord(n, "mobile", 1))
                return ("phone", "high", "Matched phone header");

            // Donor name
            if (n.Contains("اسم") || n.Contains("متبرع") || n.Contains("name") || n.Contains("donor"))
                return ("name", "high", "Matched donor name header");

            return ("ignore", "none", "Extra column (preserved in notes)");
        }

        // ---- Row Parsing & Intelligence ----

        private static DonorImportRowPreviewDto ParseRow(
            int excelRowNumber,
            object?[] row,
            Dictionary<string, DetectedColumnDto> colByField,
            List<DetectedColumnDto> noteColumns,
            List<DetectedColumnDto> extraColumns,
            Dictionary<string, ExistingDonorRef> dbByPhone,
            Dictionary<string, ExistingDonorRef> dbByNameBlood,
            Dictionary<string, int> seenPhonesInFile)
        {
            var dto = new DonorImportRowPreviewDto { RowNumber = excelRowNumber };
            var extraNoteParts = new List<string>();

            object? GetRaw(string field) => colByField.TryGetValue(field, out var col) && col.Index < row.Length ? row[col.Index] : null;

            // 1. Name
            var rawName = CellToString(GetRaw("name"));
            dto.Name = CleanText(rawName);
            if (string.IsNullOrWhiteSpace(dto.Name))
                dto.Errors.Add("Missing donor name");

            // 2. Phone (+ intelligent multi-number splitting + leading zero repair + altPhone fallback)
            var rawPhone = CellToString(GetRaw("phone"));
            var rawAltPhone = CellToString(GetRaw("altPhone"));
            var phoneResult = NormalizePhoneCell(rawPhone);

            if (phoneResult.Primary != null)
            {
                dto.PhoneNumber = phoneResult.Primary;
                dto.AutoFixes.AddRange(phoneResult.Fixes);
                foreach (var extraPhone in phoneResult.Extras)
                    extraNoteParts.Add($"Alt phone: {extraPhone}");
            }
            else
            {
                var altResult = NormalizePhoneCell(rawAltPhone);
                if (altResult.Primary != null)
                {
                    dto.PhoneNumber = altResult.Primary;
                    dto.AutoFixes.Add($"Used alternate phone as primary ({altResult.Primary})");
                    dto.AutoFixes.AddRange(altResult.Fixes);
                }
                else
                {
                    dto.PhoneNumber = CleanText(NormalizeDigits(rawPhone));
                    dto.Errors.Add(string.IsNullOrWhiteSpace(rawPhone)
                        ? "Missing phone number"
                        : $"Invalid phone number ({dto.PhoneNumber}) — must be 11 digits");
                }
            }

            if (!string.IsNullOrWhiteSpace(rawAltPhone))
            {
                var altRes = NormalizePhoneCell(rawAltPhone);
                var altText = altRes.Primary ?? CleanText(NormalizeDigits(rawAltPhone));
                if (!string.IsNullOrWhiteSpace(altText) && altText != dto.PhoneNumber)
                    extraNoteParts.Add($"Alt phone: {altText}");
            }

            // 3. Blood Group
            var rawBg = CellToString(GetRaw("bloodGroup"));
            var parsedBg = TryParseBloodGroup(rawBg);
            if (parsedBg.HasValue)
            {
                dto.BloodGroup = (int)parsedBg.Value;
                var canonical = FormatBloodGroup(parsedBg.Value);
                if (!string.Equals(rawBg.Trim(), canonical, StringComparison.Ordinal))
                    dto.AutoFixes.Add($"Normalized blood group ({rawBg.Trim()} → {canonical})");
            }
            else
            {
                dto.Errors.Add(string.IsNullOrWhiteSpace(rawBg)
                    ? "Missing blood group"
                    : $"Unrecognized blood group '{rawBg.Trim()}'");
            }

            // 4. Gender (explicit or intelligent name inference)
            var rawGender = CellToString(GetRaw("gender"));
            var explicitGender = TryParseExplicitGender(rawGender);
            if (explicitGender.HasValue)
            {
                dto.Gender = (int)explicitGender.Value;
            }
            else
            {
                var (inferred, wasConfident) = InferGenderFromName(dto.Name);
                dto.Gender = (int)inferred;
                if (!string.IsNullOrWhiteSpace(dto.Name))
                {
                    dto.AutoFixes.Add(wasConfident
                        ? $"Inferred gender ({(inferred == Gender.F ? "Female" : "Male")}) from name"
                        : "Defaulted missing gender to Male");
                }
            }

            // 5. Age / Birth Year / Birth Date
            var rawAgeObj = GetRaw("ageOrBirth");
            var rawAgeStr = CellToString(rawAgeObj);
            if (string.IsNullOrWhiteSpace(rawAgeStr))
            {
                dto.Age = 25;
                dto.AutoFixes.Add("Estimated age as 25 (birth year/age missing)");
                dto.Warnings.Add("Age defaulted to 25 — edit if known");
            }
            else if (TryParseAgeOrBirthYear(rawAgeObj, out var age, out var ageFix, out var ageError))
            {
                dto.Age = age;
                if (!string.IsNullOrEmpty(ageFix)) dto.AutoFixes.Add(ageFix);
            }
            else
            {
                dto.Age = age > 0 ? age : null;
                dto.Errors.Add(ageError ?? $"Invalid age/birth value '{rawAgeStr}'");
            }

            // 6. Dates & Smart Availability
            var lastDonation = TryParseExcelDate(GetRaw("lastDonationDate"));
            if (lastDonation.HasValue)
                dto.LastDonationDate = lastDonation.Value.ToString("yyyy-MM-dd");

            var availability = TryParseExcelDate(GetRaw("availability"));
            if (availability.HasValue)
            {
                dto.Availability = availability.Value.ToString("yyyy-MM-dd");
            }
            else if (lastDonation.HasValue)
            {
                var waitDays = dto.Gender == (int)Gender.F ? 120 : 90;
                var computedAvail = lastDonation.Value.AddDays(waitDays);
                dto.Availability = computedAvail.ToString("yyyy-MM-dd");
                dto.AutoFixes.Add($"Calculated availability (+{waitDays} days from last donation)");
            }
            else
            {
                dto.Availability = DateTime.Today.ToString("yyyy-MM-dd");
                dto.AutoFixes.Add("Set availability to today (not specified in sheet)");
            }

            // 7. Notes + Extra Columns
            foreach (var nc in noteColumns)
            {
                var v = nc.Index < row.Length ? CleanText(CellToString(row[nc.Index])) : string.Empty;
                if (!string.IsNullOrWhiteSpace(v))
                    extraNoteParts.Add(v);
            }

            foreach (var ec in extraColumns)
            {
                var v = ec.Index < row.Length ? CleanText(CellToString(row[ec.Index])) : string.Empty;
                if (!string.IsNullOrWhiteSpace(v))
                    extraNoteParts.Add($"{ec.Header}: {v}");
            }

            if (extraNoteParts.Count > 0)
                dto.NoteText = string.Join(" | ", extraNoteParts.Distinct(StringComparer.OrdinalIgnoreCase));

            // 8. Duplicate Detection (Database + In-File)
            if (dto.PhoneNumber.Length == 11)
            {
                if (dbByPhone.TryGetValue(dto.PhoneNumber, out var existing))
                {
                    dto.DuplicateType = "database";
                    dto.ExistingDonorId = existing.Id;
                    dto.ExistingDonorName = existing.Name;
                    dto.Warnings.Add($"Matches existing donor #{existing.Id} ({existing.Name})");
                }
                else if (seenPhonesInFile.TryGetValue(dto.PhoneNumber, out var firstRow))
                {
                    dto.DuplicateType = "inFile";
                    dto.Warnings.Add($"Duplicate phone in this file (first seen on row {firstRow})");
                }
                else
                {
                    seenPhonesInFile[dto.PhoneNumber] = excelRowNumber;
                }
            }
            else if (!string.IsNullOrWhiteSpace(dto.Name) && dto.BloodGroup.HasValue)
            {
                var key = $"{NormalizeArabic(dto.Name)}|{dto.BloodGroup.Value}";
                if (dbByNameBlood.TryGetValue(key, out var existing))
                {
                    dto.DuplicateType = "database";
                    dto.ExistingDonorId = existing.Id;
                    dto.ExistingDonorName = existing.Name;
                    dto.Warnings.Add($"Same name & blood group as donor #{existing.Id}");
                }
            }

            // 9. Final Status & Selection
            if (dto.Errors.Count > 0)
            {
                dto.Status = "error";
                dto.Selected = false;
            }
            else if (dto.DuplicateType != "none")
            {
                dto.Status = "duplicate";
                dto.Selected = false;
            }
            else if (dto.AutoFixes.Count > 0)
            {
                dto.Status = "autofixed";
                dto.Selected = true;
            }
            else
            {
                dto.Status = "ready";
                dto.Selected = true;
            }

            return dto;
        }

        // ---- Normalization Helpers ----

        private record PhoneParseResult(string? Primary, List<string> Extras, List<string> Fixes);

        private static PhoneParseResult NormalizePhoneCell(object? rawObj)
        {
            var raw = CellToString(rawObj);
            if (string.IsNullOrWhiteSpace(raw))
                return new PhoneParseResult(null, new(), new());

            var normalized = NormalizeDigits(StripBidi(raw));
            var parts = Regex.Split(normalized, @"[/\\|,;&\r\n]+|\s+و\s+|\s+او\s+|\s+أو\s+")
                .Select(p => p.Trim())
                .Where(p => !string.IsNullOrWhiteSpace(p))
                .ToList();

            var validNumbers = new List<string>();
            var fixes = new List<string>();

            foreach (var part in parts)
            {
                var (num, fix) = NormalizeSinglePhoneCandidate(part);
                if (num != null && !validNumbers.Contains(num))
                {
                    validNumbers.Add(num);
                    if (!string.IsNullOrEmpty(fix)) fixes.Add(fix);
                }
            }

            if (validNumbers.Count == 0)
                return new PhoneParseResult(null, new(), new());

            if (validNumbers.Count > 1)
                fixes.Add($"Split multi-phone cell ({validNumbers.Count} numbers found; extra saved to notes)");

            return new PhoneParseResult(validNumbers[0], validNumbers.Skip(1).ToList(), fixes);
        }

        private static (string? Phone, string? Fix) NormalizeSinglePhoneCandidate(string? input)
        {
            if (string.IsNullOrWhiteSpace(input)) return (null, null);
            var clean = NormalizeDigits(StripBidi(input)).Trim();
            var digits = DigitsOnly(clean);
            if (string.IsNullOrEmpty(digits)) return (null, null);

            // Handle +20 / 0020 / 20 prefix for Egyptian mobiles
            if (digits.StartsWith("0020") && digits.Length == 14)
            {
                var fixedNum = "0" + digits[4..];
                return (fixedNum, $"Removed +20 country code ({digits} → {fixedNum})");
            }
            if (digits.StartsWith("20") && digits.Length == 12 && (digits[2] == '1'))
            {
                var fixedNum = "0" + digits[2..];
                return (fixedNum, $"Removed 20 country code ({digits} → {fixedNum})");
            }

            // Handle Excel stripping leading 0 on Egyptian mobile numbers (10/11/12/15 + 8 digits)
            if (digits.Length == 10 && (digits.StartsWith("10") || digits.StartsWith("11") || digits.StartsWith("12") || digits.StartsWith("15")))
            {
                var fixedNum = "0" + digits;
                return (fixedNum, $"Restored leading 0 stripped by Excel ({digits} → {fixedNum})");
            }

            if (digits.Length == 11)
            {
                var fix = clean != digits ? $"Cleaned phone formatting ({clean} → {digits})" : null;
                return (digits, fix);
            }

            return (null, null);
        }

        private static BloodGroup? TryParseBloodGroup(object? rawObj)
        {
            var raw = CellToString(rawObj);
            if (string.IsNullOrWhiteSpace(raw)) return null;

            var s = NormalizeDigits(StripBidi(raw)).Trim().ToUpperInvariant();
            if (int.TryParse(s, out var enumNum) && enumNum >= 1 && enumNum <= 8)
                return (BloodGroup)enumNum;

            // Normalize Arabic letters & words
            s = s.Replace("موجب", "+").Replace("موجبة", "+").Replace("ايجابي", "+").Replace("إيجابي", "+")
                 .Replace("سالب", "-").Replace("سالبة", "-").Replace("سلبي", "-")
                 .Replace("POSITIVE", "+").Replace("POS", "+").Replace("_POSITIVE", "+")
                 .Replace("NEGATIVE", "-").Replace("NEG", "-").Replace("_NEGATIVE", "-")
                 .Replace("أ ب", "AB").Replace("اب", "AB").Replace("أ", "A").Replace("إ", "A").Replace("آ", "A").Replace("ا", "A")
                 .Replace("ب", "B").Replace("او", "O").Replace("أو", "O").Replace("و", "O")
                 .Replace(" ", "").Replace("_", "").Replace("(", "").Replace(")", "");

            // Common typo: zero instead of letter O (e.g. "0+" / "0-")
            if (s == "0+") s = "O+";
            if (s == "0-") s = "O-";

            // Reversed sign e.g. "+A" -> "A+"
            if (s.Length >= 2 && (s[0] == '+' || s[0] == '-'))
                s = s[1..] + s[0];

            return s switch
            {
                "A+" => BloodGroup.A_Positive,
                "A-" => BloodGroup.A_Negative,
                "B+" => BloodGroup.B_Positive,
                "B-" => BloodGroup.B_Negative,
                "AB+" => BloodGroup.AB_Positive,
                "AB-" => BloodGroup.AB_Negative,
                "O+" => BloodGroup.O_Positive,
                "O-" => BloodGroup.O_Negative,
                _ => null
            };
        }

        private static string FormatBloodGroup(BloodGroup bg) => bg switch
        {
            BloodGroup.A_Positive => "A+",
            BloodGroup.A_Negative => "A-",
            BloodGroup.B_Positive => "B+",
            BloodGroup.B_Negative => "B-",
            BloodGroup.AB_Positive => "AB+",
            BloodGroup.AB_Negative => "AB-",
            BloodGroup.O_Positive => "O+",
            BloodGroup.O_Negative => "O-",
            _ => ""
        };

        private static bool TryParseAgeOrBirthYear(object? rawObj, out int age, out string? autoFix, out string? error)
        {
            age = 0;
            autoFix = null;
            error = null;
            var today = DateTime.Today;

            if (rawObj is DateTime dt)
            {
                age = ComputeAgeFromDate(dt, today);
                if (age is >= 18 and <= 80)
                {
                    autoFix = $"Calculated age {age} from birth date ({dt:yyyy-MM-dd})";
                    return true;
                }
                error = $"Calculated age {age} from {dt:yyyy-MM-dd} is outside valid range (18–80)";
                return false;
            }

            var text = CleanText(NormalizeDigits(CellToString(rawObj)));
            if (string.IsNullOrWhiteSpace(text)) return false;

            // Direct numeric age or 4-digit birth year or Excel serial date
            if (double.TryParse(text, NumberStyles.Float, CultureInfo.InvariantCulture, out var num))
            {
                var intVal = (int)Math.Round(num);
                if (intVal is >= 1 and <= 120)
                {
                    age = intVal;
                    if (age is >= 18 and <= 80) return true;
                    error = $"Age {age} is outside valid donor range (18–80)";
                    return false;
                }
                if (intVal is >= 1930 and <= 2025)
                {
                    age = today.Year - intVal;
                    if (age is >= 18 and <= 80)
                    {
                        autoFix = $"Calculated age {age} from birth year {intVal}";
                        return true;
                    }
                    error = $"Birth year {intVal} gives age {age}, outside valid range (18–80)";
                    return false;
                }
                if (num is >= 15000 and <= 50000)
                {
                    var serialDate = DateTime.FromOADate(num);
                    age = ComputeAgeFromDate(serialDate, today);
                    if (age is >= 18 and <= 80)
                    {
                        autoFix = $"Calculated age {age} from Excel birth date ({serialDate:yyyy-MM-dd})";
                        return true;
                    }
                    error = $"Birth date {serialDate:yyyy-MM-dd} gives age {age}, outside valid range (18–80)";
                    return false;
                }
            }

            // String date e.g. 15/03/1998 or 1998-03-15
            var parsedDate = TryParseDateString(text);
            if (parsedDate.HasValue)
            {
                age = ComputeAgeFromDate(parsedDate.Value, today);
                if (age is >= 18 and <= 80)
                {
                    autoFix = $"Calculated age {age} from birth date ({parsedDate.Value:yyyy-MM-dd})";
                    return true;
                }
                error = $"Birth date {parsedDate.Value:yyyy-MM-dd} gives age {age}, outside valid range (18–80)";
                return false;
            }

            // Extract embedded 4-digit year e.g. "مواليد 1996"
            var yearMatch = Regex.Match(text, @"\b(19[4-9]\d|20[0-1]\d)\b");
            if (yearMatch.Success && int.TryParse(yearMatch.Value, out var extractedYear))
            {
                age = today.Year - extractedYear;
                if (age is >= 18 and <= 80)
                {
                    autoFix = $"Extracted birth year {extractedYear} → age {age}";
                    return true;
                }
                error = $"Birth year {extractedYear} gives age {age}, outside valid range (18–80)";
                return false;
            }

            error = $"Could not parse age or birth year from '{text}'";
            return false;
        }

        private static int ComputeAgeFromDate(DateTime dob, DateTime today)
        {
            var age = today.Year - dob.Year;
            if (dob.Date > today.AddYears(-age)) age--;
            return age;
        }

        private static Gender? TryParseExplicitGender(object? rawObj)
        {
            var raw = CellToString(rawObj);
            if (string.IsNullOrWhiteSpace(raw)) return null;
            var n = NormalizeArabic(raw).ToLowerInvariant();
            return n switch
            {
                "m" or "male" or "man" or "boy" or "0" or "ذكر" or "مذكر" or "ولد" or "شاب" => Gender.M,
                "f" or "female" or "woman" or "girl" or "1" or "انثي" or "مؤنث" or "بنت" or "فتاه" or "سيده" => Gender.F,
                _ => null
            };
        }

        private static (Gender Gender, bool Confident) InferGenderFromName(string fullName)
        {
            if (string.IsNullOrWhiteSpace(fullName)) return (Gender.M, false);
            var first = fullName.Split(' ', StringSplitOptions.RemoveEmptyEntries).FirstOrDefault() ?? string.Empty;
            var norm = NormalizeArabic(first).ToLowerInvariant();
            if (string.IsNullOrEmpty(norm)) return (Gender.M, false);

            if (CommonMaleExceptions.Contains(norm)) return (Gender.M, true);
            if (CommonFemaleNames.Contains(norm)) return (Gender.F, true);

            // Arabic feminine ending heuristics (تاء مربوطة / ألف التأنيث الممدودة)
            if (first.EndsWith('ة') || (norm.Length >= 4 && norm.EndsWith("اء")))
                return (Gender.F, true);

            return (Gender.M, false);
        }

        private static DateTime? TryParseExcelDate(object? rawObj)
        {
            if (rawObj == null) return null;
            if (rawObj is DateTime dt)
                return dt.Year is >= 1950 and <= 2100 ? dt.Date : null;

            if (rawObj is double d && d is >= 20000 and <= 65000)
            {
                try { return DateTime.FromOADate(d).Date; }
                catch { return null; }
            }

            return TryParseDateString(CellToString(rawObj));
        }

        private static DateTime? TryParseDateString(string? raw)
        {
            if (string.IsNullOrWhiteSpace(raw)) return null;
            var text = CleanText(NormalizeDigits(raw));
            if (string.IsNullOrWhiteSpace(text)) return null;

            string[] formats =
            [
                "yyyy-MM-dd", "yyyy/MM/dd", "d/M/yyyy", "dd/MM/yyyy", "d-M-yyyy", "dd-MM-yyyy",
                "d.M.yyyy", "dd.MM.yyyy", "M/d/yyyy", "MM/dd/yyyy", "d/M/yy", "dd/MM/yy",
                "M/yyyy", "MM/yyyy", "yyyy-MM", "dd MMM yyyy", "d MMM yyyy"
            ];

            if (DateTime.TryParseExact(text, formats, CultureInfo.InvariantCulture, DateTimeStyles.None, out var exact))
                return exact.Year is >= 1950 and <= 2100 ? exact.Date : null;

            if (DateTime.TryParse(text, CultureInfo.InvariantCulture, DateTimeStyles.None, out var parsed)
                && parsed.Year is >= 1950 and <= 2100)
                return parsed.Date;

            return null;
        }

        private static bool IsRepeatedHeaderRow(object?[] row, object?[] headerRow, List<int> activeCols)
        {
            var matches = 0;
            var compared = 0;
            foreach (var c in activeCols)
            {
                var h = c < headerRow.Length ? CleanText(CellToString(headerRow[c])) : string.Empty;
                var v = c < row.Length ? CleanText(CellToString(row[c])) : string.Empty;
                if (string.IsNullOrEmpty(h)) continue;
                compared++;
                if (string.Equals(h, v, StringComparison.OrdinalIgnoreCase)) matches++;
            }
            return compared >= 3 && matches >= Math.Ceiling(compared * 0.7);
        }

        private static string CellToString(object? value)
        {
            if (value == null || value == DBNull.Value) return string.Empty;
            if (value is DateTime dt) return dt.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
            if (value is double d)
                return Math.Abs(d % 1) < 1e-9
                    ? d.ToString("0", CultureInfo.InvariantCulture)
                    : d.ToString("G15", CultureInfo.InvariantCulture);
            if (value is decimal dec)
                return dec == Math.Truncate(dec)
                    ? dec.ToString("0", CultureInfo.InvariantCulture)
                    : dec.ToString(CultureInfo.InvariantCulture);
            return value.ToString()?.Trim() ?? string.Empty;
        }

        private static string CleanText(string? s)
        {
            if (string.IsNullOrWhiteSpace(s)) return string.Empty;
            return Regex.Replace(StripBidi(s), @"\s+", " ").Trim();
        }

        private static string StripBidi(string s)
            => Regex.Replace(s, @"[\u200E\u200F\u202A-\u202E\u2066-\u2069\uFEFF]", "");

        private static string NormalizeDigits(string s)
        {
            if (string.IsNullOrEmpty(s)) return s;
            var sb = new StringBuilder(s.Length);
            foreach (var ch in s)
            {
                if (ch is >= '\u0660' and <= '\u0669') sb.Append((char)('0' + (ch - '\u0660')));
                else if (ch is >= '\u06F0' and <= '\u06F9') sb.Append((char)('0' + (ch - '\u06F0')));
                else sb.Append(ch);
            }
            return sb.ToString();
        }

        private static string DigitsOnly(string s) => Regex.Replace(s, @"\D", "");

        private static string NormalizeArabic(string s)
        {
            if (string.IsNullOrWhiteSpace(s)) return string.Empty;
            var clean = StripBidi(s).Trim();
            // Strip diacritics & tatweel
            clean = Regex.Replace(clean, @"[\u064B-\u065F\u0670\u0640]", "");
            clean = clean
                .Replace('أ', 'ا').Replace('إ', 'ا').Replace('آ', 'ا')
                .Replace('ة', 'ه')
                .Replace('ى', 'ي');
            return Regex.Replace(clean, @"\s+", " ").Trim();
        }

        private static string NormalizeHeader(string header)
            => NormalizeArabic(header).ToLowerInvariant();

        private static bool HasFuzzyWord(string normalizedHeader, string target, int maxDistance)
        {
            foreach (var word in Regex.Split(normalizedHeader, @"[\s\-_/\\.:,]+"))
            {
                if (word.Length >= 4 && Levenshtein(word, target) <= maxDistance)
                    return true;
            }
            return false;
        }

        private static int Levenshtein(string a, string b)
        {
            // Damerau-Levenshtein (counts adjacent transpositions like "gendre" -> "gender" as distance 1)
            var dp = new int[a.Length + 1, b.Length + 1];
            for (var i = 0; i <= a.Length; i++) dp[i, 0] = i;
            for (var j = 0; j <= b.Length; j++) dp[0, j] = j;
            for (var i = 1; i <= a.Length; i++)
            {
                for (var j = 1; j <= b.Length; j++)
                {
                    var cost = a[i - 1] == b[j - 1] ? 0 : 1;
                    var best = Math.Min(
                        Math.Min(dp[i - 1, j] + 1, dp[i, j - 1] + 1),
                        dp[i - 1, j - 1] + cost);
                    if (i > 1 && j > 1 && a[i - 1] == b[j - 2] && a[i - 2] == b[j - 1])
                        best = Math.Min(best, dp[i - 2, j - 2] + 1);
                    dp[i, j] = best;
                }
            }
            return dp[a.Length, b.Length];
        }

        private static string ColumnIndexToLetter(int index)
        {
            var col = string.Empty;
            var n = index + 1;
            while (n > 0)
            {
                var rem = (n - 1) % 26;
                col = (char)('A' + rem) + col;
                n = (n - 1) / 26;
            }
            return col;
        }
    }
}
