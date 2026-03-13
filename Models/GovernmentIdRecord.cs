namespace DocIntegral.Models
{
    public class GovernmentIdRecord
    {
        public int Id { get; set; }
        public required string DocumentType { get; set; } 
        public required string DocumentNumber { get; set; } 
    }
}