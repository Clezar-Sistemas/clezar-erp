using System.Text;
using System.Threading.RateLimiting;
using ClezarERP.Api.Infraestrutura.Desenvolvimento;
using ClezarERP.Api.Infraestrutura.Erros;
using ClezarERP.Api.Infraestrutura.Idempotencia;
using ClezarERP.Api.Infraestrutura.Observabilidade;
using ClezarERP.Api.Infraestrutura.Seguranca;
using ClezarERP.Api.Infraestrutura.Validacao;
using ClezarERP.Api.Infraestrutura.Tenancy;
using ClezarERP.Application.Comum.Abstractions;
using ClezarERP.Application.Identidade.Administracao;
using ClezarERP.Application.Identidade.Auth;
using ClezarERP.Application.Pessoas.Clientes;
using ClezarERP.Application.Pessoas.Fornecedores;
using ClezarERP.Application.Pessoas.Revendedores;
using ClezarERP.Domain.Entities.Identidade;
using ClezarERP.Infra.Services.Identidade;
using ClezarERP.Infra.Services.Pessoas;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Services.Comum;
using ClezarERP.Infra.Tenancy;
using FluentValidation;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.FileProviders;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;
using Serilog;
using Serilog.Formatting.Compact;

var builder = WebApplication.CreateBuilder(args);

builder.Host.UseSerilog((contexto, services, log) =>
{
    log.ReadFrom.Configuration(contexto.Configuration)
        .ReadFrom.Services(services)
        .Enrich.FromLogContext()
        .Destructure.With<MascaraDeSegredos>();

    if (contexto.HostingEnvironment.IsProduction())
    {
        log.WriteTo.Console(new CompactJsonFormatter());
    }
    else
    {
        log.WriteTo.Console();
    }
});

builder.Services.AddOptions<JwtOptions>()
    .BindConfiguration(JwtOptions.Secao)
    .Validate(o => Encoding.UTF8.GetByteCount(o.Key) >= 32, "Jwt:Key precisa ter ao menos 32 bytes.")
    .ValidateOnStart();

builder.Services.AddHttpContextAccessor();
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddScoped<ITenantContext, HttpTenantContext>();
builder.Services.AddScoped<TenantConnectionInterceptor>();
builder.Services.AddDbContext<ClezarDbContext>((services, options) =>
    options.UseNpgsql(
        builder.Configuration.GetConnectionString("Default"),
        npgsql => npgsql.MigrationsAssembly(typeof(ClezarDbContext).Assembly.FullName))
        .UseSnakeCaseNamingConvention()
        .AddInterceptors(services.GetRequiredService<TenantConnectionInterceptor>()));

builder.Services.AddScoped<IPasswordHasher<Usuario>, PasswordHasher<Usuario>>();
builder.Services.AddScoped<IAuthService, AuthService>();
builder.Services.AddScoped<INumeracao, NumeracaoService>();
builder.Services.AddScoped<IRegistroDeIdempotencia, RegistroDeIdempotenciaEf>();
builder.Services.AddScoped<IClienteService, ClienteService>();
builder.Services.AddScoped<IRevendedorService, RevendedorService>();
builder.Services.AddScoped<IFornecedorService, FornecedorService>();
builder.Services.AddScoped<IAdministracaoService, AdministracaoService>();

builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer();
builder.Services.AddOptions<JwtBearerOptions>(JwtBearerDefaults.AuthenticationScheme)
    .Configure<IOptions<JwtOptions>>((bearer, jwt) =>
    {
        bearer.MapInboundClaims = false;
        bearer.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuer = jwt.Value.Issuer,
            ValidateAudience = true,
            ValidAudience = jwt.Value.Audience,
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwt.Value.Key)),
            ClockSkew = TimeSpan.Zero,
        };
    });
builder.Services.AddAuthorization(options => options.Configurar());

var limiteAuth = builder.Configuration.GetValue("RateLimit:Auth:PorMinuto", 10);
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddPolicy(PoliticasDeSeguranca.LimiteAuth, http => RateLimitPartition.GetFixedWindowLimiter(
        http.Connection.RemoteIpAddress?.ToString() ?? "desconhecido",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = limiteAuth, Window = TimeSpan.FromMinutes(1) }));
});

builder.Services.AddProblemDetails(options => options.CustomizeProblemDetails = ctx =>
    ctx.ProblemDetails.Extensions["traceId"] = System.Diagnostics.Activity.Current?.Id ?? ctx.HttpContext.TraceIdentifier);
builder.Services.AddExceptionHandler<TratadorDeExcecoes>();
builder.Services.AddValidatorsFromAssemblyContaining<Program>(includeInternalTypes: true);
// O gerador de OpenAPI lê estas opções (e o MVC, as de AddJsonOptions abaixo): enums como texto nos dois.
builder.Services.ConfigureHttpJsonOptions(o => o.SerializerOptions.Converters.Add(new System.Text.Json.Serialization.JsonStringEnumConverter()));
builder.Services.AddControllers(options => options.Filters.Add<FiltroDeValidacao>())
    // Enums trafegam como texto ("Atacado"), legíveis e estáveis no contrato.
    .AddJsonOptions(o => o.JsonSerializerOptions.Converters.Add(new System.Text.Json.Serialization.JsonStringEnumConverter()));
builder.Services.AddOpenApi();
builder.Services.AddHealthChecks().AddDbContextCheck<ClezarDbContext>(tags: ["ready"]);

var app = builder.Build();

// Modo "migrar": aplica as migrations pendentes e sai. Roda como serviço de uma execução no compose,
// com a conexão do dono do schema (a aplicação em si usa o papel clezar_app, que não altera o schema).
// Com "--semear" (só em Development) também cria os dados de exemplo da seção "Semente".
if (args.Contains("--migrar") || args.Contains("--semear"))
{
    await using var escopo = app.Services.CreateAsyncScope();
    var contexto = escopo.ServiceProvider.GetRequiredService<ClezarDbContext>();
    await contexto.Database.MigrateAsync();
    Mensagens.MigracoesAplicadas(app.Logger);

    if (args.Contains("--semear"))
    {
        if (!app.Environment.IsDevelopment())
        {
            throw new InvalidOperationException("--semear só é permitido em Development.");
        }

        var opcoes = app.Configuration.GetSection("Semente").Get<OpcoesDeSemente>() ?? new OpcoesDeSemente();
        await SemeadorDeDesenvolvimento.SemearAsync(app.Configuration.GetConnectionString("Default")!, opcoes, app.Logger);
    }

    return;
}

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi().AllowAnonymous();
}

app.UseMiddleware<CorrelacaoMiddleware>();
app.UseSerilogRequestLogging();
app.UseExceptionHandler();
app.UseStatusCodePages();
// Instaladores do desktop para o auto-update (electron-updater, feed genérico em /updates). Só leitura e anônimo:
// são binários do app, sem dados de ninguém. Habilitado quando Updates:Directory existe.
var pastaDeUpdates = app.Configuration["Updates:Directory"];
if (!string.IsNullOrWhiteSpace(pastaDeUpdates) && Directory.Exists(pastaDeUpdates))
{
    app.UseStaticFiles(new StaticFileOptions
    {
        FileProvider = new PhysicalFileProvider(pastaDeUpdates),
        RequestPath = "/updates",
        ServeUnknownFileTypes = true,
    });
}

app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();
app.UseMiddleware<IdentidadeNoLogMiddleware>();

app.MapControllers();
// Liveness: o processo responde. Readiness: depende do banco. /health é alias de liveness.
var semChecagens = new HealthCheckOptions { Predicate = _ => false };
app.MapHealthChecks("/health", semChecagens).AllowAnonymous();
app.MapHealthChecks("/health/live", semChecagens).AllowAnonymous();
app.MapHealthChecks("/health/ready", new HealthCheckOptions { Predicate = r => r.Tags.Contains("ready") }).AllowAnonymous();

await BootstrapAdministrador.ExecutarAsync(app.Services, app.Configuration, app.Logger);

app.Run();

public partial class Program;
