using System.Globalization;
using Bogus;
using ClezarERP.Application.Abstractions;
using ClezarERP.Domain.Entities;
using ClezarERP.Infra.Data;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Api.Desenvolvimento;

/// <summary>Dados de exemplo para o ambiente local, lidos da seção "Semente" do appsettings.Development.json.</summary>
public sealed class OpcoesDeSemente
{
    public List<string> Empresas { get; set; } = [];

    public List<UsuarioDeSemente> Usuarios { get; set; } = [];

    /// <summary>Quantos clientes gerar por empresa (nome da empresa → quantidade). Só gera se a empresa ainda não tiver nenhum.</summary>
    public Dictionary<string, int> ClientesPorEmpresa { get; set; } = [];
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

        foreach (var (nomeDaEmpresa, quantidade) in opcoes.ClientesPorEmpresa)
        {
            var empresa = empresas[nomeDaEmpresa];
            await using var daEmpresa = Contexto(conexaoDoDono, empresa.Id);
            if (await daEmpresa.Clientes.AnyAsync(ct))
            {
                continue;
            }

            daEmpresa.Clientes.AddRange(ClientesDeExemplo(quantidade));
            await daEmpresa.SaveChangesAsync(ct);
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

    /// <summary>Clientes plausíveis (nomes, telefones e cidades brasileiros), sempre os mesmos para a mesma quantidade.</summary>
    public static List<Cliente> ClientesDeExemplo(int quantidade)
    {
        var faker = new Faker("pt_BR") { Random = new Randomizer(2026) };
        var cpfs = new HashSet<string>();
        var clientes = new List<Cliente>(quantidade);
        for (var i = 0; i < quantidade; i++)
        {
            var revendedora = i % 5 == 0;
            string? documento = null;
            if (i % 3 != 0)
            {
                do
                {
                    documento = CpfValido(faker.Random.Int(100_000_000, 999_999_999));
                }
                while (!cpfs.Add(documento));
            }

            clientes.Add(new Cliente
            {
                Nome = faker.Name.FullName(),
                TipoDePreco = revendedora ? TipoDePreco.Atacado : TipoDePreco.Varejo,
                EhRevendedora = revendedora,
                Documento = documento,
                Telefone = "41" + faker.Random.Int(900_000_000, 999_999_999).ToString(CultureInfo.InvariantCulture),
                Cidade = faker.Address.City(),
                Uf = faker.Address.StateAbbr(),
            });
        }

        return clientes;
    }

    /// <summary>CPF com os dois dígitos verificadores corretos, a partir dos nove primeiros dígitos.</summary>
    public static string CpfValido(int nove)
    {
        var cpf = nove.ToString(CultureInfo.InvariantCulture);
        cpf += Digito(cpf);
        return cpf + Digito(cpf);

        static char Digito(string numero)
        {
            var soma = 0;
            for (var i = 0; i < numero.Length; i++)
            {
                soma += (numero[i] - '0') * (numero.Length + 1 - i);
            }

            var resto = soma * 10 % 11;
            return (char)('0' + (resto == 10 ? 0 : resto));
        }
    }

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
