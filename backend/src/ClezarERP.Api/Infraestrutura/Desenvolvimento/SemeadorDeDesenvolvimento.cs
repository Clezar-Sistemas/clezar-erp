using System.Globalization;
using Bogus;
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

        foreach (var (nomeDaEmpresa, quantidade) in opcoes.RevendedoresPorEmpresa)
        {
            var empresa = empresas[nomeDaEmpresa];
            await using var daEmpresa = Contexto(conexaoDoDono, empresa.Id);
            if (await daEmpresa.Revendedores.AnyAsync(ct))
            {
                continue;
            }

            daEmpresa.Revendedores.AddRange(RevendedoresDeExemplo(quantidade));
            await daEmpresa.SaveChangesAsync(ct);
        }

        foreach (var (nomeDaEmpresa, quantidade) in opcoes.FornecedoresPorEmpresa)
        {
            var empresa = empresas[nomeDaEmpresa];
            await using var daEmpresa = Contexto(conexaoDoDono, empresa.Id);
            if (await daEmpresa.Fornecedores.AnyAsync(ct))
            {
                continue;
            }

            daEmpresa.Fornecedores.AddRange(FornecedoresDeExemplo(quantidade));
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
                Documento = documento,
                Telefone = "41" + faker.Random.Int(900_000_000, 999_999_999).ToString(CultureInfo.InvariantCulture),
                Cidade = faker.Address.City(),
                Uf = faker.Address.StateAbbr(),
            });
        }

        return clientes;
    }

    /// <summary>Revendedores plausíveis, sempre os mesmos para a mesma quantidade (com outra sequência de nomes que os clientes).</summary>
    public static List<Revendedor> RevendedoresDeExemplo(int quantidade)
    {
        var faker = new Faker("pt_BR") { Random = new Randomizer(2027) };
        var cpfs = new HashSet<string>();
        var revendedores = new List<Revendedor>(quantidade);
        for (var i = 0; i < quantidade; i++)
        {
            string documento;
            do
            {
                documento = CpfValido(faker.Random.Int(100_000_000, 999_999_999));
            }
            while (!cpfs.Add(documento));

            revendedores.Add(new Revendedor
            {
                Nome = faker.Name.FullName(),
                Documento = documento,
                Telefone = "41" + faker.Random.Int(900_000_000, 999_999_999).ToString(CultureInfo.InvariantCulture),
                Cidade = faker.Address.City(),
                Uf = faker.Address.StateAbbr(),
            });
        }

        return revendedores;
    }

    /// <summary>Fornecedores plausíveis, sempre os mesmos para a mesma quantidade (com outra sequência de nomes).</summary>
    public static List<Fornecedor> FornecedoresDeExemplo(int quantidade)
    {
        var faker = new Faker("pt_BR") { Random = new Randomizer(2028) };
        var cpfs = new HashSet<string>();
        var fornecedores = new List<Fornecedor>(quantidade);
        for (var i = 0; i < quantidade; i++)
        {
            string documento;
            do
            {
                documento = CnpjValido(faker.Random.Int(10_000_000, 99_999_999));
            }
            while (!cpfs.Add(documento));

            fornecedores.Add(new Fornecedor
            {
                Nome = faker.Company.CompanyName(),
                Documento = documento,
                Telefone = "41" + faker.Random.Int(900_000_000, 999_999_999).ToString(CultureInfo.InvariantCulture),
                Cidade = faker.Address.City(),
                Uf = faker.Address.StateAbbr(),
            });
        }

        return fornecedores;
    }

    /// <summary>CNPJ de matriz (filial 0001) com os dois dígitos verificadores corretos, a partir dos oito primeiros dígitos.</summary>
    public static string CnpjValido(int oito)
    {
        var cnpj = oito.ToString("D8", CultureInfo.InvariantCulture) + "0001";
        cnpj += Digito(cnpj);
        return cnpj + Digito(cnpj);

        static char Digito(string numero)
        {
            // Pesos de 2 a 9 da direita para a esquerda, recomeçando em 2.
            var soma = 0;
            var peso = 2;
            for (var i = numero.Length - 1; i >= 0; i--)
            {
                soma += (numero[i] - '0') * peso;
                peso = peso == 9 ? 2 : peso + 1;
            }

            var resto = soma % 11;
            return (char)('0' + (resto < 2 ? 0 : 11 - resto));
        }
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
