using ClezarERP.Api.Infraestrutura.Composicao;
using ClezarERP.Api.Infraestrutura.Observabilidade;
using ClezarERP.Api.Infraestrutura.Proxy;
using ClezarERP.Api.Infraestrutura.Seguranca;
using ClezarERP.Infra.Data;
using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Serilog;

var builder = WebApplication.CreateBuilder(args);

// O maior corpo legítimo é uma planilha ou um OFX de 5 MB em base64 (~6,7 MB); o padrão do Kestrel (30 MB) deixa passar muito mais.
builder.WebHost.ConfigureKestrel(kestrel => kestrel.Limits.MaxRequestBodySize = 10 * 1024 * 1024);

builder.Host.UseLogDaAplicacao();
builder.Services
    .AddPersistencia(builder.Configuration)
    .AddServicosDeNegocio(builder.Configuration)
    .AddArmazenamentoDeImagens(builder.Configuration, builder.Environment)
    .AddSeguranca(builder.Configuration)
    .AddProxyConfiavel(builder.Configuration)
    .AddApi();

var app = builder.Build();

if (await ComandosDeManutencao.ExecutarAsync(app, args))
{
    return;
}

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi().AllowAnonymous();
}

app.UseProxyConfiavel();
app.UseMiddleware<CorrelacaoMiddleware>();
app.UseSerilogRequestLogging();
app.UseExceptionHandler();
app.UseStatusCodePages();
app.UseAtualizacoesDoDesktop();
app.UseArmazenamentoLocal();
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
