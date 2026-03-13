namespace DocIntegral.Models;

public class User
{
    public int Id { get; set; }
    public required string Username { get; set; }
    public required string PasswordHash { get; set; }
    
    // Make sure this line exists!
    public string Role { get; set; } = "User"; 
}