using ClezarERP.Api.Tenancy;
using ClezarERP.Application.Abstractions;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Tenancy;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddHttpContextAccessor();
builder.Services.AddScoped<ITenantContext, HttpTenantContext>();
builder.Services.AddScoped<TenantConnectionInterceptor>();
builder.Services.AddDbContext<ClezarDbContext>((services, options) =>
    options.UseNpgsql(
        builder.Configuration.GetConnectionString("Default"),
        npgsql => npgsql.MigrationsAssembly(typeof(ClezarDbContext).Assembly.FullName))
        .UseSnakeCaseNamingConvention()
        .AddInterceptors(services.GetRequiredService<TenantConnectionInterceptor>()));

builder.Services.AddControllers();
builder.Services.AddOpenApi();
builder.Services.AddHealthChecks();

var app = builder.Build();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.UseAuthorization();

app.MapControllers();
app.MapHealthChecks("/health");

app.Run();

public partial class Program;
