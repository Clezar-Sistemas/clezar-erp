using ClezarERP.Application.Comum.Abstractions;
using ClezarERP.Domain.Entities.Identidade;
using ClezarERP.Domain.Entities.Pessoas;
using ClezarERP.Infra.Data;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Api.Infraestrutura.Desenvolvimento;

/// <summary>Dados de exemplo para o ambiente local, lidos da seção "Semente" do appsettings.Development.json.</summary>
public sealed class OpcoesDeSemente
{
    public List<string> Empresas { get; set; } = [];

    public List<UsuarioDeSemente> Usuarios { get; set; } = [];

    /// <summary>Quantos clientes gerar por empresa (nome da empresa → quantidade). Só gera se a empresa ainda não tiver nenhum.</summary>
    public Dictionary<string, int> ClientesPorEmpresa { get; set; } = [];

    /// <summary>Quantos revendedores gerar por empresa (nome da empresa → quantidade). Só gera se a empresa ainda não tiver nenhum.</summary>
    public Dictionary<string, int> RevendedoresPorEmpresa { get; set; } = [];

    /// <summary>Quantos fornecedores gerar por empresa (nome da empresa → quantidade). Só gera se a empresa ainda não tiver nenhum.</summary>
    public Dictionary<string, int> FornecedoresPorEmpresa { get; set; } = [];

    /// <summary>Quantas marcas gerar por empresa (nome da empresa → quantidade, até 6). Só gera se a empresa ainda não tiver nenhuma.</summary>
    public Dictionary<string, int> MarcasPorEmpresa { get; set; } = [];

    /// <summary>Quantas coleções gerar por empresa (nome da empresa → quantidade, até 6). Só gera se a empresa ainda não tiver nenhuma.</summary>
    public Dictionary<string, int> ColecoesPorEmpresa { get; set; } = [];

    /// <summary>Quantas composições gerar por empresa (nome da empresa → quantidade, até 5). Só gera se a empresa ainda não tiver nenhuma.</summary>
    public Dictionary<string, int> ComposicoesPorEmpresa { get; set; } = [];

    /// <summary>Quantas categorias gerar por empresa (nome da empresa → quantidade, até 11, em árvore). Só gera se a empresa ainda não tiver nenhuma.</summary>
    public Dictionary<string, int> CategoriasPorEmpresa { get; set; } = [];

    /// <summary>Quantas grades gerar por empresa (nome da empresa → quantidade, até 2: Adulto e Infantil). Só gera se a empresa ainda não tiver nenhuma.</summary>
    public Dictionary<string, int> GradesPorEmpresa { get; set; } = [];

    /// <summary>Quantos produtos gerar por empresa (nome da empresa → quantidade), usando as marcas, categorias, coleções e grades já semeadas. Só gera se a empresa ainda não tiver nenhum.</summary>
    public Dictionary<string, int> ProdutosPorEmpresa { get; set; } = [];
}

public sealed class UsuarioDeSemente
{
    public string Login { get; set; } = "";

    public string Nome { get; set; } = "";

    public string Senha { get; set; } = "";

    public bool AdministradorGlobal { get; set; }

    public List<string> Empresas { get; set; } = [];
}

/// <summary>
/// Popula o banco de desenvolvimento com empresas, usuários e clientes de exemplo. Roda só pelo comando
/// <c>--semear</c> da API, só em Development, depois das migrations. Idempotente: o que já existe fica como está.
/// </summary>
public static partial class SemeadorDeDesenvolvimento
{
    /// <summary>O que se gera por empresa, nesta ordem. Um cadastro novo entra aqui.</summary>
    private static readonly ISementePorEmpresa[] Sementes = [new SementeDeClientes(), new SementeDeRevendedores(), new SementeDeFornecedores(), new SementeDeMarcas(), new SementeDeColecoes(), new SementeDeComposicoes(), new SementeDeCategorias(), new SementeDeGrades(), new SementeDeProdutos()];

    public static async Task SemearAsync(string conexaoDoDono, OpcoesDeSemente opcoes, ILogger log, CancellationToken ct = default)
    {
        ArgumentNullException.ThrowIfNull(opcoes);
        ArgumentNullException.ThrowIfNull(log);

        await using var semEmpresa = Contexto(conexaoDoDono, null);
        var empresas = await semEmpresa.Empresas.ToDictionaryAsync(e => e.Nome, ct);
        foreach (var nome in opcoes.Empresas.Where(n => !empresas.ContainsKey(n)))
        {
            var nova = new Empresa { Nome = nome };
            semEmpresa.Empresas.Add(nova);
            empresas[nome] = nova;
        }

        var hasher = new PasswordHasher<Usuario>();
        var logins = await semEmpresa.Usuarios.Select(u => u.Login).ToListAsync(ct);
        foreach (var dados in opcoes.Usuarios.Where(u => !logins.Contains(u.Login)))
        {
            var usuario = new Usuario { Login = dados.Login, Nome = dados.Nome, AdministradorGlobal = dados.AdministradorGlobal, DeveTrocarSenha = false };
            usuario.SenhaHash = hasher.HashPassword(usuario, dados.Senha);
            foreach (var nomeDaEmpresa in dados.Empresas)
            {
                usuario.Empresas.Add(new UsuarioEmpresa { Empresa = empresas[nomeDaEmpresa] });
            }

            semEmpresa.Usuarios.Add(usuario);
        }

        await semEmpresa.SaveChangesAsync(ct);

        foreach (var semente in Sementes)
        {
            foreach (var (nomeDaEmpresa, quantidade) in semente.QuantidadesDe(opcoes))
            {
                var empresa = empresas[nomeDaEmpresa];
                await using var daEmpresa = Contexto(conexaoDoDono, empresa.Id);
                if (await semente.JaTemAsync(daEmpresa, ct))
                {
                    continue;
                }

                semente.Adicionar(daEmpresa, quantidade);
                await daEmpresa.SaveChangesAsync(ct);
            }
        }

        Mensagens.Semeado(log, opcoes.Empresas.Count, opcoes.Usuarios.Count);
    }

    private static ClezarDbContext Contexto(string conexao, Guid? empresa) =>
        new(
            new DbContextOptionsBuilder<ClezarDbContext>()
                .UseNpgsql(conexao, o => o.MigrationsAssembly(typeof(ClezarDbContext).Assembly.FullName))
                .UseSnakeCaseNamingConvention()
                .Options,
            new ContextoFixo(empresa));

    // Para os testes e quem precisar dos mesmos dados de exemplo fora do semeador.
    public static List<Cliente> ClientesDeExemplo(int quantidade) => new SementeDeClientes().Gerar(quantidade);

    public static List<Revendedor> RevendedoresDeExemplo(int quantidade) => new SementeDeRevendedores().Gerar(quantidade);

    public static List<Fornecedor> FornecedoresDeExemplo(int quantidade) => new SementeDeFornecedores().Gerar(quantidade);

    private sealed class ContextoFixo(Guid? empresa) : ITenantContext
    {
        public Guid? EmpresaId { get; } = empresa;

        public Guid? UsuarioId => null;
    }

    private static partial class Mensagens
    {
        [LoggerMessage(Level = LogLevel.Information, Message = "Dados de exemplo prontos ({Empresas} empresas, {Usuarios} usuários).")]
        public static partial void Semeado(ILogger log, int empresas, int usuarios);
    }
}
