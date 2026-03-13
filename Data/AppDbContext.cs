using DocIntegral.Models;
using Microsoft.EntityFrameworkCore;
using System.Collections.Generic;

namespace DocIntegral.Data
{
    public class AppDbContext : DbContext
    {
        public AppDbContext(DbContextOptions<AppDbContext> options) : base(options) { }

        public DbSet<User> Users { get; set; }
        public DbSet<GovernmentIdRecord> GovernmentIds { get; set; }

        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            base.OnModelCreating(modelBuilder);

            // Here is where you add your custom IDs! 
            var myValidIds = new List<GovernmentIdRecord>
            {
                new GovernmentIdRecord { Id = 1, DocumentType = "Aadhaar", DocumentNumber = "989967194201" },
                new GovernmentIdRecord { Id = 2, DocumentType = "PAN", DocumentNumber = "ABCDE1234F" }
                // You can keep adding more IDs here whenever you want
            };

            modelBuilder.Entity<GovernmentIdRecord>().HasData(myValidIds);
        }
    }
}