
using Microsoft.AspNetCore.Mvc;
using System.Text.RegularExpressions;
using System.Collections.Generic;
using System.Linq;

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

[ApiController]
[Route("api/[controller]")]
public class DocumentController : ControllerBase
{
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
        
        // Define scoring criteria for each document type
        var scores = new Dictionary<string, double>
        {
            { "PAN", CalculateScore(upperText, new[] { "INCOME TAX", "PERMANENT ACCOUNT", "TAX DEPARTMENT", "GOVT. OF INDIA" }, @"[A-Z]{5}[0-9]{4}[A-Z]") },
            { "AADHAAR", CalculateScore(upperText, new[] { "AADHAAR", "UNIQUE IDENTIFICATION", "UIDAI", "GOVERNMENT OF INDIA" }, @"[0-9]{4}\s?[0-9]{4}\s?[0-9]{4}") },
            { "VOTER_ID", CalculateScore(upperText, new[] { "ELECTION COMMISSION", "ELECTORAL", "EPIC", "VOTER ID", "IDENTITY CARD" }, @"[A-Z]{3}[0-9]{7}") },
            { "PASSPORT", CalculateScore(upperText, new[] { "PASSPORT", "REPUBLIC OF INDIA", "P<IND", "SURNAME", "GIVEN NAMES" }, @"[A-Z][0-9]{7}") },
            { "PASSBOOK", CalculateScore(upperText, new[] { "PASSBOOK", "PASS BOOK", "IFSC", "MICR", "BRANCH", "ACCOUNT NO", "SAVINGS", "STATEMENT", "UNION BANK" }, @"[0-9]{9,18}") }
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
            case "PASSBOOK":
                res.DocumentType = "Bank Passbook";
                res.ExtractedId = Regex.Match(text, @"[0-9]{9,18}").Value;
                res.Message = "Banking record validated via financial markers.";
                break;
        }

        if (string.IsNullOrEmpty(res.ExtractedId)) res.ExtractedId = "Pattern Illegible";
        return res;
    }
}
