using Microsoft.AspNetCore.Mvc;
using System.Text.RegularExpressions;
using System.Collections.Generic;
using System.Linq;
using DocIntegral.Data; // Added to access AppDbContext
using Microsoft.EntityFrameworkCore; // Added for database querying
using Microsoft.AspNetCore.Authorization; // Added for security
using DocIntegral.Models; // Added to access GovernmentIdRecord
using System.Threading.Tasks; // Added for async tasks

namespace DocIntegral.Api.Controllers;

public class TextVerificationRequest
{
    public string RawText { get; set; } = "";
    public string FileName { get; set; } = "";
}

public class ValidationResult
{
    public bool IsValid { get; set; }
    public string ExtractedId { get; set; } = "Not Detected";
    public string IdentifiedType { get; set; } = "UNKNOWN";
    public string DocumentType { get; set; } = "Invalid Document";
    public string Message { get; set; } = "";
    public double Confidence { get; set; }
    public Dictionary<string, string> Fields { get; set; } = new();
}

// Added to map the incoming JSON from React for the double-check
public class ValidationRequest
{
    public string DocumentType { get; set; } = "";
    public string DocumentNumber { get; set; } = "";
}

[ApiController]
[Route("api/[controller]")]
public class DocumentController : ControllerBase
{
    // --- NEW: Database Connection ---
    private readonly AppDbContext _context;

    public DocumentController(AppDbContext context)
    {
        _context = context;
    }
    // --------------------------------

    // --- YOUR EXACT ORIGINAL OCR VERIFY ENDPOINT ---
    [HttpPost("verify")]
    public IActionResult Verify([FromBody] TextVerificationRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.RawText) || request.RawText.Length < 12)
            return Ok(new ValidationResult { 
                IsValid = false, 
                Message = "Document text is too sparse. Ensure the image is clear and encompasses the whole card.", 
                DocumentType = "Low Quality Scan" 
            });

        var result = IdentifyAndValidate(request.RawText);
        return Ok(result);
    }

    private ValidationResult IdentifyAndValidate(string text)
    {
        string upperText = Regex.Replace(text.ToUpper(), @"\s+", " ");
        
        // Define scoring criteria for each document type (Passbook excluded)
        var scores = new Dictionary<string, double>
        {
            { "PAN", CalculateScore(upperText, new[] { "INCOME TAX", "PERMANENT ACCOUNT", "TAX DEPARTMENT", "GOVT. OF INDIA" }, @"[A-Z]{5}[0-9]{4}[A-Z]") },
            { "AADHAAR", CalculateScore(upperText, new[] { "AADHAAR", "UNIQUE IDENTIFICATION", "UIDAI", "GOVERNMENT OF INDIA" }, @"[0-9]{4}\s?[0-9]{4}\s?[0-9]{4}") },
            { "VOTER_ID", CalculateScore(upperText, new[] { "ELECTION COMMISSION", "ELECTORAL", "EPIC", "VOTER ID", "IDENTITY CARD" }, @"[A-Z]{3}[0-9]{7}") },
            { "PASSPORT", CalculateScore(upperText, new[] { "PASSPORT", "REPUBLIC OF INDIA", "P<IND", "SURNAME", "GIVEN NAMES" }, @"[A-Z][0-9]{7}") }
        };

        // Strict Exclusion: If banking keywords are found, it's NOT an Aadhaar card
        bool isBanking = upperText.Contains("IFSC") || upperText.Contains("MICR") || upperText.Contains("ACCOUNT NO");
        if (isBanking) scores["AADHAAR"] = 0;

        var bestMatch = scores.OrderByDescending(x => x.Value).First();

        if (bestMatch.Value < 1.0)
        {
            return new ValidationResult { IsValid = false, Message = "Document format not recognized. Please provide a standard Indian ID.", DocumentType = "Unrecognized" };
        }

        return MapResult(upperText, bestMatch.Key);
    }

    private double CalculateScore(string text, string[] keywords, string regex)
    {
        double score = 0;
        foreach (var kw in keywords) if (text.Contains(kw)) score += 1.0;
        if (Regex.IsMatch(text, regex)) score += 5.0; // Pattern is the strongest indicator
        return score;
    }

    private ValidationResult MapResult(string text, string type)
    {
        var res = new ValidationResult { IsValid = true, IdentifiedType = type };
        
        switch (type)
        {
            case "PAN":
                res.DocumentType = "PAN Card";
                res.ExtractedId = Regex.Match(text, @"[A-Z]{5}[0-9]{4}[A-Z]").Value;
                res.Message = "Identity verified via Permanent Account Number.";
                break;
            case "AADHAAR":
                res.DocumentType = "Aadhaar Card";
                res.ExtractedId = Regex.Match(text, @"[0-9]{4}\s?[0-9]{4}\s?[0-9]{4}").Value;
                res.Message = "Identity confirmed via UID sequence.";
                break;
            case "VOTER_ID":
                res.DocumentType = "Voter ID Card";
                res.ExtractedId = Regex.Match(text, @"[A-Z]{3}[0-9]{7}").Value;
                res.Message = "Electoral (EPIC) markers confirmed.";
                break;
            case "PASSPORT":
                res.DocumentType = "Indian Passport";
                res.ExtractedId = Regex.Match(text, @"[A-Z][0-9]{7}").Value;
                res.Message = "Official Passport document identified.";
                break;
        }

        if (string.IsNullOrEmpty(res.ExtractedId)) res.ExtractedId = "Pattern Illegible";
        return res;
    }

    // =================================================================================
    // --- NEW: SECURE DATABASE ENDPOINTS ---
    // =================================================================================

    // 1. DATA ENTRY PORTAL (For Swagger testing)
    [HttpPost("add-id")]
    [Authorize(Roles = "Admin")] // <--- Changed from AllowAnonymous!
    public async Task<IActionResult> AddValidId([FromBody] GovernmentIdRecord request)
    {
        // Remove spaces for clean database storage
        string cleanNumber = request.DocumentNumber.Replace(" ", "");

        if (await _context.GovernmentIds.AnyAsync(g => g.DocumentNumber == cleanNumber))
            return BadRequest("This ID is already in the database.");

        request.DocumentNumber = cleanNumber;
        _context.GovernmentIds.Add(request);
        await _context.SaveChangesAsync();
        
        return Ok(new { Message = $"Successfully saved {request.DocumentType} ({request.DocumentNumber}) to the secure database!" });
    }

    // 2. THE SECURE VALIDATOR (Called by React after OCR)
    [HttpPost("validate")]
    [Authorize] // Requires the JWT Token
    public async Task<IActionResult> ValidateDocument([FromBody] ValidationRequest request)
    {
        // Clean the incoming number to match database format
        string cleanNumber = request.DocumentNumber.Replace(" ", "");

        var isValidInDb = await _context.GovernmentIds
            .AnyAsync(g => g.DocumentNumber == cleanNumber && g.DocumentType == request.DocumentType);

        if (isValidInDb)
        {
            return Ok(new { IsValid = true, Message = "Valid ID. Verified against secure database." });
        }

        return Ok(new { IsValid = false, Message = "Fake or Unregistered ID detected." });
    }
// ------------------------------------------------------------------
    // 3. ADMIN DASHBOARD: Get all saved IDs
    // ------------------------------------------------------------------
    [HttpGet("all-ids")]
    [Authorize(Roles = "Admin")] // <--- Only Admins can see the list!
    public async Task<IActionResult> GetAllIds()
    {
        var ids = await _context.GovernmentIds.ToListAsync();
        return Ok(ids);
    }

    // ------------------------------------------------------------------
    // 4. ADMIN DASHBOARD: Delete an ID by its database ID
    // ------------------------------------------------------------------
    [HttpDelete("delete-id/{id}")]
    [Authorize(Roles = "Admin")] // <--- Only Admins can delete!
    public async Task<IActionResult> DeleteId(int id)
    {
        var record = await _context.GovernmentIds.FindAsync(id);
        if (record == null)
            return NotFound(new { Message = "ID not found in database." });

        _context.GovernmentIds.Remove(record);
        await _context.SaveChangesAsync();

        return Ok(new { Message = "Record successfully deleted." });
    }
}