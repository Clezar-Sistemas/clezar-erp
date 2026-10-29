using System.Text.RegularExpressions;
using ClezarERP.Application.Abstractions;
using ClezarERP.Domain.Entities;
using ClezarERP.Infra.Data;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace ClezarERP.Api.Desenvolvimento;

/// <summary>Configuração do preparo local (seção "Desenvolvimento"). Só é lida quando o ambiente é Development.</summary>
public sealed class OpcoesDeDesenvolvimento
{
    public bool Preparar { get; set; }

    /// <summary>Conexão de superusuário do Postgres local (cria o banco, o papel da API e roda as migrations).</summary>
    public string ConexaoDono { get; set; } = "Host=localhost;Port=5433;Database=clezar;Username=postgres;Password=dev";

    public string SenhaDoPapelDaApi { get; set; } = "dev-app";

    public bool DadosDeExemplo { get; set; } = true;
}

/// <summary>
/// Deixa o ambiente local pronto ao dar F5: espera o Postgres, cria o banco e o papel <c>clezar_app</c> (sem
/// superusuário e sem BYPASSRLS, como em produção), aplica as migrations e, se o banco estiver vazio, cria
/// empresas, usuários e clientes de exemplo. Tudo idempotente. Nunca roda fora de Development.
/// </summary>
public static partial class AmbienteLocal
{
    public const string UsuarioDeExemplo = "ana.dev";

    public const string SenhaDeExemplo = "Dev-Senha-5678";

    public const string AdministradorDeExemplo = "admin";

    public const string SenhaDoAdministradorDeExemplo = "admin";

    public const string EmpresaA = "Empresa Dev A";

    public const string EmpresaB = "Empresa Dev B";

    [GeneratedRegex("^[A-Za-z0-9_-]+$")]
    private static partial Regex Simples();

    public static async Task PrepararAsync(OpcoesDeDesenvolvimento opcoes, ILogger log, CancellationToken ct = default)
    {
        ArgumentNullException.ThrowIfNull(opcoes);
        ArgumentNullException.ThrowIfNull(log);

        var dono = new NpgsqlConnectionStringBuilder(opcoes.ConexaoDono);
        var banco = dono.Database ?? throw new InvalidOperationException("ConexaoDono precisa informar o banco.");
        if (!Simples().IsMatch(banco) || !Simples().IsMatch(opcoes.SenhaDoPapelDaApi))
        {
            throw new InvalidOperationException("Nome do banco e senha do papel só podem ter letras, números, hífen e sublinhado.");
        }

        await CriarBancoAsync(dono, banco, log, ct);
        await CriarPapelAsync(dono, opcoes.SenhaDoPapelDaApi, ct);

        await using (var contexto = Contexto(dono.ConnectionString, null))
        {
            await contexto.Database.MigrateAsync(ct);
        }

        if (opcoes.DadosDeExemplo)
        {
            await SemearAsync(dono.ConnectionString, log, ct);
        }

        Mensagens.AmbienteLocalPronto(log, banco);
    }

    private static async Task CriarBancoAsync(NpgsqlConnectionStringBuilder dono, string banco, ILogger log, CancellationToken ct)
    {
        var administrativa = new NpgsqlConnectionStringBuilder(dono.ConnectionString) { Database = "postgres", Timeout = 3 };

        // O container do Postgres demora alguns segundos para aceitar conexões: tenta por até um minuto.
        var limite = DateTime.UtcNow.AddSeconds(60);
        while (true)
        {
            try
            {
                await using var conexao = new NpgsqlConnection(administrativa.ConnectionString);
                await conexao.OpenAsync(ct);
                await using var existe = new NpgsqlCommand("select 1 from pg_database where datname = @nome", conexao);
                existe.Parameters.AddWithValue("nome", banco);
                if (await existe.ExecuteScalarAsync(ct) is null)
                {
                    await using var criar = new NpgsqlCommand($"create database \"{banco}\"", conexao);
                    await criar.ExecuteNonQueryAsync(ct);
                }

                return;
            }
            catch (Exception ex) when (ex is NpgsqlException or System.Net.Sockets.SocketException && DateTime.UtcNow < limite)
            {
                Mensagens.EsperandoPostgres(log, administrativa.Host ?? "localhost", administrativa.Port);
                await Task.Delay(TimeSpan.FromSeconds(2), ct);
            }
        }
    }

    private static async Task CriarPapelAsync(NpgsqlConnectionStringBuilder dono, string senha, CancellationToken ct)
    {
        await using var conexao = new NpgsqlConnection(dono.ConnectionString);
        await conexao.OpenAsync(ct);
        await using var comando = new NpgsqlCommand($"""
            DO $$
            BEGIN
              IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'clezar_app') THEN
                CREATE ROLE clezar_app LOGIN PASSWORD '{senha}' NOSUPERUSER NOBYPASSRLS;
              END IF;
            END $$;
            GRANT USAGE ON SCHEMA public TO clezar_app;
            ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO clezar_app;
            """, conexao);
        await comando.ExecuteNonQueryAsync(ct);
    }

    private static ClezarDbContext Contexto(string conexao, Guid? empresa) =>
        new(
            new DbContextOptionsBuilder<ClezarDbContext>()
                .UseNpgsql(conexao, o => o.MigrationsAssembly(typeof(ClezarDbContext).Assembly.FullName))
                .UseSnakeCaseNamingConvention()
                .Options,
            new ContextoFixo(empresa));

    private static async Task SemearAsync(string conexao, ILogger log, CancellationToken ct)
    {
        await using var semEmpresa = Contexto(conexao, null);
        var hasher = new PasswordHasher<Usuario>();
        if (await semEmpresa.Empresas.AnyAsync(e => e.Nome == EmpresaA, ct))
        {
            // Banco já semeado antes: mantém o admin de desenvolvimento com a senha atual do exemplo.
            var existente = await semEmpresa.Usuarios.FirstOrDefaultAsync(u => u.Login == AdministradorDeExemplo, ct);
            if (existente is not null
                && hasher.VerifyHashedPassword(existente, existente.SenhaHash, SenhaDoAdministradorDeExemplo) == PasswordVerificationResult.Failed)
            {
                existente.SenhaHash = hasher.HashPassword(existente, SenhaDoAdministradorDeExemplo);
                await semEmpresa.SaveChangesAsync(ct);
            }

            return;
        }

        var a = new Empresa { Nome = EmpresaA };
        var b = new Empresa { Nome = EmpresaB };
        semEmpresa.Empresas.AddRange(a, b);

        Usuario Novo(string login, string nome, string senha, bool administrador, params Empresa[] empresas)
        {
            var usuario = new Usuario { Login = login, Nome = nome, AdministradorGlobal = administrador, DeveTrocarSenha = false };
            usuario.SenhaHash = hasher.HashPassword(usuario, senha);
            foreach (var empresa in empresas)
            {
                usuario.Empresas.Add(new UsuarioEmpresa { Empresa = empresa });
            }

            return usuario;
        }

        semEmpresa.Usuarios.AddRange(
            Novo(AdministradorDeExemplo, "Administrador (dev)", SenhaDoAdministradorDeExemplo, true, a, b),
            Novo(UsuarioDeExemplo, "Ana (dev)", SenhaDeExemplo, false, a, b),
            Novo("bia.dev", "Bia (dev)", SenhaDeExemplo, false, b));
        await semEmpresa.SaveChangesAsync(ct);

        // Clientes de exemplo na Empresa Dev A; a B fica vazia, útil para conferir o isolamento.
        await using var daA = Contexto(conexao, a.Id);
        daA.Clientes.AddRange(ClientesDeExemplo());
        await daA.SaveChangesAsync(ct);

        Mensagens.DadosDeExemploCriados(log);
    }

    private static IEnumerable<Cliente> ClientesDeExemplo()
    {
        string[] nomes = ["Ana", "Beatriz", "Carla", "Daniela", "Eduarda", "Fernanda", "Gabriela", "Helena", "Isabela", "Joana"];
        string[] sobrenomes = ["Silva", "Souza", "Oliveira", "Santos", "Lima", "Pereira", "Costa", "Ribeiro", "Almeida", "Nunes"];
        (string Cidade, string Uf)[] cidades = [("Curitiba", "PR"), ("Londrina", "PR"), ("Maringá", "PR"), ("Joinville", "SC"), ("Florianópolis", "SC")];

        for (var i = 0; i < 25; i++)
        {
            var (cidade, uf) = cidades[i % cidades.Length];
            var revendedora = i % 5 == 0;
            yield return new Cliente
            {
                Nome = $"{nomes[i % nomes.Length]} {sobrenomes[i * 3 % sobrenomes.Length]}",
                TipoDePreco = revendedora ? TipoDePreco.Atacado : TipoDePreco.Varejo,
                EhRevendedora = revendedora,
                Documento = i % 3 == 0 ? null : CpfDeExemplo(i + 1),
                Telefone = $"4199{(1000000 + (i * 4321)).ToString(System.Globalization.CultureInfo.InvariantCulture)[..7]}",
                Cidade = cidade,
                Uf = uf,
            };
        }
    }

    /// <summary>CPF com dígitos verificadores corretos, derivado de uma semente.</summary>
    internal static string CpfDeExemplo(int semente)
    {
        var baseCpf = (100000000 + (semente * 7919 % 899999999)).ToString(System.Globalization.CultureInfo.InvariantCulture)[..9];
        baseCpf += Digito(baseCpf);
        return baseCpf + Digito(baseCpf);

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
        [LoggerMessage(Level = LogLevel.Information, Message = "Aguardando o Postgres em {Host}:{Porta}...")]
        public static partial void EsperandoPostgres(ILogger log, string host, int porta);

        [LoggerMessage(Level = LogLevel.Information, Message = "Dados de exemplo criados (usuários ana.dev, bia.dev e admin).")]
        public static partial void DadosDeExemploCriados(ILogger log);

        [LoggerMessage(Level = LogLevel.Information, Message = "Ambiente local pronto (banco {Banco}).")]
        public static partial void AmbienteLocalPronto(ILogger log, string banco);
    }
}
