using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.IdentityModel.Tokens;
using System.Text;
using DocIntegral.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.Builder;
using Microsoft.Extensions.DependencyInjection;
using System;

var builder = WebApplication.CreateBuilder(args);

// Connects the app to your SQLite database using the connection string
builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseSqlite(builder.Configuration.GetConnectionString("DefaultConnection") ?? "Data Source=govtid.db"));

// --- BULLETPROOF AUTHENTICATION BLOCK ---
builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        // If appsettings.json fails, it will safely fall back to these default strings!
        var jwtKey = builder.Configuration["Jwt:Key"] ?? "ThisIsASuperSecretKeyForYourGovtIdApp12345!";
        var jwtIssuer = builder.Configuration["Jwt:Issuer"] ?? "GovtIdValidator";
        var jwtAudience = builder.Configuration["Jwt:Audience"] ?? "GovtIdUsers";

        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidateAudience = true,
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,
            ValidIssuer = jwtIssuer,
            ValidAudience = jwtAudience,
            IssuerSigningKey = new SymmetricSecurityKey(System.Text.Encoding.UTF8.GetBytes(jwtKey))
        };
    });
builder.Services.AddAuthorization();

// Add services
builder.Services.AddControllers();

// ---> ADDED SWAGGER BUILDER SERVICES <---
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen();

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

app.UseDeveloperExceptionPage();

// ---> ADDED SWAGGER UI WEB PAGE <---
app.UseSwagger();
app.UseSwaggerUI();

// This automatically creates govtid.db and inserts your custom IDs when the app starts
using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    db.Database.EnsureCreated();
}

// Essential Middleware
app.UseCors("AllowAll");
app.UseRouting();

app.UseAuthentication(); // Must come before Authorization!
app.UseAuthorization();

// Map controllers for standard API routes
app.MapControllers();

// Health check for frontend pinging
app.MapGet("/api/health", () => Results.Ok(new { status = "online", timestamp = System.DateTime.Now }));

Console.WriteLine("=============================================");
Console.WriteLine("🚀 DOCINTEGRAL .NET 8 ENGINE RUNNING");
Console.WriteLine("🔗 Endpoint: http://127.0.0.1:5000");
Console.WriteLine("🔗 Swagger:  http://127.0.0.1:5000/swagger"); // Added a handy link!
Console.WriteLine("=============================================");

app.Run("http://127.0.0.1:5000");