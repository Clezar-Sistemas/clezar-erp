using System.Text;
using System.Threading.RateLimiting;
using ClezarERP.Api.Infraestrutura.Erros;
using ClezarERP.Api.Infraestrutura.Idempotencia;
using ClezarERP.Api.Infraestrutura.Seguranca;
using ClezarERP.Api.Infraestrutura.Tenancy;
using ClezarERP.Api.Infraestrutura.Validacao;
using ClezarERP.Application.Comum.Abstractions;
using ClezarERP.Application.Identidade.Administracao;
using ClezarERP.Application.Identidade.Auth;
using ClezarERP.Application.Identidade.Foto;
using ClezarERP.Application.Identidade.Preferencias;
using ClezarERP.Application.Estoque.Categorias;
using ClezarERP.Application.Estoque.Colecoes;
using ClezarERP.Application.Estoque.Composicoes;
using ClezarERP.Application.Estoque.Grades;
using ClezarERP.Application.Estoque.Imagens;
using ClezarERP.Application.Estoque.Importacao;
using ClezarERP.Application.Estoque.Movimentacoes;
using ClezarERP.Application.Estoque.Produtos;
using ClezarERP.Application.Estoque.Marcas;
using ClezarERP.Application.Compras.CondicoesDePagamento;
using ClezarERP.Application.Compras.Consultas;
using ClezarERP.Application.Compras.Registros;
using ClezarERP.Application.Encomendas.Registros;
using ClezarERP.Application.Fichas.Registros;
using ClezarERP.Api.Infraestrutura.Whatsapp;
using ClezarERP.Application.Vendas.Configuracao;
using ClezarERP.Application.Vendas.Consultas;
using ClezarERP.Application.Vendas.Registros;
using ClezarERP.Infra.Services.Compras;
using ClezarERP.Infra.Services.Encomendas;
using ClezarERP.Infra.Services.Fichas;
using ClezarERP.Infra.Services.Vendas;
using ClezarERP.Application.Financeiro.Bancos;
using ClezarERP.Application.Plataforma.Auditoria;
using ClezarERP.Application.Plataforma.Dados;
using Microsoft.AspNetCore.DataProtection;
using ClezarERP.Application.Financeiro.CategoriasFinanceiras;
using ClezarERP.Application.Financeiro.ContasBancarias;
using ClezarERP.Application.Financeiro.Conciliacao;
using ClezarERP.Application.Financeiro.Consultas;
using ClezarERP.Application.Financeiro.ContasRecorrentes;
using ClezarERP.Application.Financeiro.Extrato;
using ClezarERP.Application.Financeiro.Meios;
using ClezarERP.Application.Financeiro.Operadoras;
using ClezarERP.Application.Financeiro.Titulos;
using ClezarERP.Application.Plataforma.Integracoes;
using ClezarERP.Application.Plataforma.Jobs;
using ClezarERP.Infra.Services.Plataforma;
using ClezarERP.Application.Pessoas.Clientes;
using ClezarERP.Application.Pessoas.Fornecedores;
using ClezarERP.Application.Pessoas.Revendedores;
using ClezarERP.Domain.Entities.Identidade;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Services.Comum;
using ClezarERP.Infra.Services.Estoque;
using ClezarERP.Infra.Services.Estoque.Importacao;
using ClezarERP.Infra.Services.Financeiro;
using ClezarERP.Infra.Services.Identidade;
using ClezarERP.Infra.Services.Pessoas;
using ClezarERP.Infra.Tenancy;
using FluentValidation;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;

namespace ClezarERP.Api.Infraestrutura.Composicao;

/// <summary>
/// O que o <c>Program.cs</c> liga, agrupado por assunto: cada método registra uma parte da aplicação, e um cadastro
/// novo só mexe em <see cref="AddServicosDeNegocio"/>.
/// </summary>
internal static class ServicosDaAplicacao
{
    public static IServiceCollection AddPersistencia(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddHttpContextAccessor();
        // O "hoje" do sistema é o de Brasília, não o do servidor.
        services.AddSingleton<TimeProvider>(RelogioDoBrasil.Instancia);
        services.AddScoped<HttpTenantContext>();
        services.AddScoped<ITenantContext>(p => p.GetRequiredService<HttpTenantContext>());
        services.AddScoped<IEmpresaDoProcesso>(p => p.GetRequiredService<HttpTenantContext>());
        services.AddScoped<TenantConnectionInterceptor>();
        services.AddDbContext<ClezarDbContext>((provedor, options) =>
            options.UseNpgsql(
                configuration.GetConnectionString("Default"),
                npgsql => npgsql.MigrationsAssembly(typeof(ClezarDbContext).Assembly.FullName))
                .UseSnakeCaseNamingConvention()
                .AddInterceptors(provedor.GetRequiredService<TenantConnectionInterceptor>()));

        return services;
    }

    public static IServiceCollection AddServicosDeNegocio(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddOptions<DadosOptions>().Bind(configuration.GetSection(DadosOptions.Secao));
        // Os segredos das integrações são cifrados; a chave fica na pasta de dados do servidor.
        services.AddDataProtection()
            .SetApplicationName("ClezarERP")
            .PersistKeysToFileSystem(new DirectoryInfo(Path.Combine(configuration.GetSection(DadosOptions.Secao).Get<DadosOptions>()?.PastaEfetiva ?? new DadosOptions().PastaEfetiva, "chaves")));
        services.AddSingleton<IProtetorDeSegredos, ProtetorDeSegredos>();
        services.AddScoped<IPasswordHasher<Usuario>, PasswordHasher<Usuario>>();
        services.AddSingleton<IEmissorDeToken, EmissorDeTokenJwt>();
        services.AddScoped<IAuthService, AuthService>();
        services.AddScoped<IPreferenciasDoUsuarioService, PreferenciasDoUsuarioService>();
        services.AddScoped<IFotoDoUsuarioService, FotoDoUsuarioService>();
        services.AddScoped<INumeracao, NumeracaoService>();
        services.AddScoped<LimpezaDeRegistros>();
        // Desligável (Manutencao:FaxinaPeriodica=false): os testes a chamam à mão, para não ter apagamento rodando por baixo deles.
        if (configuration.GetValue("Manutencao:FaxinaPeriodica", true))
        {
            services.AddHostedService<ClezarERP.Api.Infraestrutura.Manutencao.FaxinaPeriodica>();
        }

        services.AddScoped<IRegistroDeIdempotencia, RegistroDeIdempotenciaEf>();
        services.AddScoped<IClienteService, ClienteService>();
        services.AddScoped<IRevendedorService, RevendedorService>();
        services.AddScoped<IFornecedorService, FornecedorService>();
        services.AddScoped<IMarcaService, MarcaService>();
        services.AddScoped<IOperadoraService, OperadoraService>();
        services.AddScoped<IColecaoService, ColecaoService>();
        services.AddScoped<IComposicaoService, ComposicaoService>();
        services.AddScoped<ClezarERP.Application.Estoque.Selos.ISeloService, SeloService>();
        services.AddScoped<ClezarERP.Application.Estoque.Selos.IImagemDoSeloService, ImagemDoSeloService>();
        services.AddScoped<ClezarERP.Application.Catalogo.IModeloDeCatalogoService, ClezarERP.Infra.Services.Catalogo.ModeloDeCatalogoService>();
        services.AddScoped<ClezarERP.Application.Impressao.IEspelhoDeImpressaoService, ClezarERP.Infra.Services.Impressao.EspelhoDeImpressaoService>();
        services.AddScoped<ClezarERP.Application.Catalogo.IImagemDoModeloService, ClezarERP.Infra.Services.Catalogo.ImagemDoModeloService>();
        services.AddScoped<ClezarERP.Application.Catalogo.IDadosDoCatalogoService, ClezarERP.Infra.Services.Catalogo.DadosDoCatalogoService>();
        services.AddScoped<ICategoriaService, CategoriaService>();
        services.AddScoped<IGradeService, GradeService>();
        services.AddScoped<IProdutoService, ProdutoService>();
        services.AddScoped<IEdicaoEmLoteDeProdutoService, EdicaoEmLoteDeProdutoService>();
        services.AddScoped<IEstoqueService, EstoqueService>();
        services.AddScoped<IMovimentadorDeEstoque, MovimentadorDeEstoque>();
        services.AddScoped<IReservasDeEstoque, ReservasDasEncomendas>();
        services.AddScoped<IImportadorDeProdutos, ImportadorDeProdutos>();
        services.AddScoped<FontesDeCadastro>();
        services.AddSingleton<ILeitorDaImportacao, LeitorDaImportacao>();
        services.AddScoped<IOpcoesDaImportacao, OpcoesDaImportacao>();
        services.AddScoped<IConfiguracaoDeVendasService, ConfiguracaoDeVendasService>();

        services.AddWhatsapp(configuration);
        services.AddScoped<VendaService>();
        services.AddScoped<IVendaService>(sp => sp.GetRequiredService<VendaService>());
        services.AddScoped<IDevolucaoDeVendaService, DevolucaoDeVendaService>();
        services.AddScoped<IRegistradorDeVendaDeDocumento>(sp => sp.GetRequiredService<VendaService>());
        services.AddScoped<IConsultasDeVendasService, ConsultasDeVendasService>();
        services.AddScoped<ClezarERP.Application.Estoque.Consultas.IConsultasDeEstoqueService, ClezarERP.Infra.Services.Estoque.ConsultasDeEstoqueService>();
        services.AddScoped<IOrigemDosItensDeVenda, OrigemFichaDosItensDeVenda>();
        services.AddScoped<IFichaService, FichaService>();
        services.AddScoped<IConsultasDeFichasService, ConsultasDeFichasService>();
        services.AddScoped<IOrigemDosItensDeVenda, OrigemEncomendaDosItensDeVenda>();
        services.AddScoped<IEncomendaService, EncomendaService>();
        services.AddScoped<IConsultasDeEncomendasService, ConsultasDeEncomendasService>();
        services.AddScoped<IEdicaoDeVendaService, EdicaoDeVendaService>();
        services.AddScoped<IEdicaoDeFichaService, EdicaoDeFichaService>();
        services.AddScoped<IEdicaoDeEncomendaService, EdicaoDeEncomendaService>();
        services.AddScoped<IImagemDoProdutoService, ImagemDoProdutoService>();
        services.AddSingleton<IListaDeBancos, ListaDeBancosEmJson>();
        services.AddScoped<IBancoService, BancoService>();
        services.AddHttpClient(JobDeBancos.NomeDoCliente, c => c.Timeout = TimeSpan.FromSeconds(30));
        services.AddScoped<IJobDeAdministracao, JobDeBancos>();
        services.AddScoped<IJobsAdminService, JobsAdminService>();
        services.AddScoped<IAuditoriaService, AuditoriaService>();
        services.AddSingleton<ICatalogoDeIntegracoes, CatalogoDeIntegracoes>();
        services.AddSingleton<IConfiguracaoDeIntegracoes, ConfiguracaoDeIntegracoes>();
        services.AddScoped<IIntegracoesAdminService, IntegracoesAdminService>();
        services.AddScoped<IContaBancariaService, ContaBancariaService>();
        services.AddScoped<IContaRecorrenteService, ContaRecorrenteService>();
        // Desligável como a faxina: os testes geram à mão.
        if (configuration.GetValue("Manutencao:ContasRecorrentes", true))
        {
            services.AddHostedService<ClezarERP.Api.Infraestrutura.Manutencao.GeracaoDiariaDeRecorrentes>();
        }

        services.AddScoped<ClezarERP.Application.Estoque.Inventario.IInventarioService, ClezarERP.Infra.Services.Estoque.InventarioService>();
        services.AddScoped<ICategoriaFinanceiraService, CategoriaFinanceiraService>();
        services.AddScoped<ICondicaoDePagamentoService, CondicaoDePagamentoService>();
        services.AddScoped<ICompraService, CompraService>();
        services.AddScoped<IConsultasDeComprasService, ConsultasDeComprasService>();
        services.AddScoped<IMeioDePagamentoService, MeioDePagamentoService>();
        services.AddScoped<IContaReceberService, ContaReceberService>();
        services.AddScoped<IContaPagarService, ContaPagarService>();
        services.AddScoped<IExtratoService, ExtratoService>();
        services.AddScoped<IConsultasFinanceirasService, ConsultasFinanceirasService>();
        services.AddScoped<IConciliacaoService, ConciliacaoService>();
        services.AddScoped<IEmpresasAdminService, EmpresasAdminService>();
        services.AddScoped<IMinhasEmpresasService, EmpresasAdminService>();
        services.AddScoped<IUsuariosAdminService, UsuariosAdminService>();

        return services;
    }

    public static IServiceCollection AddSeguranca(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddOptions<JwtOptions>()
            .BindConfiguration(JwtOptions.Secao)
            .Validate(o => Encoding.UTF8.GetByteCount(o.Key) >= 32, "Jwt:Key precisa ter ao menos 32 bytes.")
            .ValidateOnStart();

        services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer();
        services.AddOptions<JwtBearerOptions>(JwtBearerDefaults.AuthenticationScheme)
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
        services.AddAuthorization(options => options.Configurar());

        // PBKDF2-HMAC-SHA512 com 210 mil voltas (o mínimo do OWASP para ele; o padrão do Identity é 100 mil). O hash guarda a conta de voltas
        // com que foi feito: senhas antigas continuam valendo e são regravadas no próximo login (AuthService).
        services.Configure<PasswordHasherOptions>(o => o.IterationCount = configuration.GetValue("Seguranca:IteracoesDaSenha", 210_000));

        var limiteAuth = configuration.GetValue("RateLimit:Auth:PorMinuto", 10);
        services.AddRateLimiter(options =>
        {
            options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
            options.AddPolicy(PoliticasDeSeguranca.LimiteAuth, http => RateLimitPartition.GetFixedWindowLimiter(
                http.Connection.RemoteIpAddress?.ToString() ?? "desconhecido",
                _ => new FixedWindowRateLimiterOptions { PermitLimit = limiteAuth, Window = TimeSpan.FromMinutes(1) }));
        });

        return services;
    }

    public static IServiceCollection AddApi(this IServiceCollection services)
    {
        services.AddProblemDetails(options => options.CustomizeProblemDetails = ctx =>
            ctx.ProblemDetails.Extensions["traceId"] = System.Diagnostics.Activity.Current?.Id ?? ctx.HttpContext.TraceIdentifier);
        services.AddExceptionHandler<TratadorDeExcecoes>();
        services.AddValidatorsFromAssemblyContaining<Program>(includeInternalTypes: true);
        // O gerador de OpenAPI lê estas opções (e o MVC, as de AddJsonOptions abaixo): enums como texto nos dois.
        services.ConfigureHttpJsonOptions(o => o.SerializerOptions.Converters.Add(new System.Text.Json.Serialization.JsonStringEnumConverter()));
        services.AddControllers(options => options.Filters.Add<FiltroDeValidacao>())
            // Enums trafegam como texto ("Atacado"), legíveis e estáveis no contrato.
            .AddJsonOptions(o => o.JsonSerializerOptions.Converters.Add(new System.Text.Json.Serialization.JsonStringEnumConverter()))
            // Corpo ou parâmetro ilegível: o texto do framework vem em inglês e cita tipos, e nunca vai para a tela.
            .ConfigureApiBehaviorOptions(o => o.InvalidModelStateResponseFactory = contexto =>
                new Microsoft.AspNetCore.Mvc.BadRequestObjectResult(new Microsoft.AspNetCore.Mvc.ValidationProblemDetails(
                    contexto.ModelState.Keys.ToDictionary(campo => campo, _ => (string[])["Valor não reconhecido. Confira e tente de novo."]))
                {
                    Status = StatusCodes.Status400BadRequest,
                    Title = "Não foi possível entender os dados enviados. Confira e tente de novo.",
                }));
        services.AddOpenApi(opcoes => opcoes.AddSchemaTransformer((esquema, _, _) =>
        {
            // Um enum que aparece como propriedade anulável ganhava "null" entre os valores, conforme a ordem em que o gerador o encontrava
            // (o contrato mudava de forma ao entrar uma tela nova). A anulabilidade é da propriedade, nunca do enum.
            if (esquema.Enum is { Count: > 0 } valores)
            {
                for (var i = valores.Count - 1; i >= 0; i--)
                {
                    if (valores[i] is null)
                    {
                        valores.RemoveAt(i);
                    }
                }
            }

            return Task.CompletedTask;
        }));
        services.AddHealthChecks().AddDbContextCheck<ClezarDbContext>(tags: ["ready"]);

        return services;
    }
}
