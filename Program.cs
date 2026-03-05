
using Microsoft.AspNetCore.Builder;
using Microsoft.Extensions.DependencyInjection;

var builder = WebApplication.CreateBuilder(args);

// Add services
builder.Services.AddControllers();
builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowAll", policy =>
    {
        policy.AllowAnyOrigin()
              .AllowAnyMethod()
              .AllowAnyHeader();
    });
});

var app = builder.Build();

// Essential Middleware
app.UseCors("AllowAll");
app.UseRouting();

// Map controllers for standard API routes
app.MapControllers();

// Health check for frontend pinging
app.MapGet("/api/health", () => Results.Ok(new { status = "online", timestamp = System.DateTime.Now }));

Console.WriteLine("=============================================");
Console.WriteLine("🚀 DOCINTEGRAL .NET 8 ENGINE RUNNING");
Console.WriteLine("🔗 Endpoint: http://127.0.0.1:5000");
Console.WriteLine("=============================================");

app.Run("http://127.0.0.1:5000");
