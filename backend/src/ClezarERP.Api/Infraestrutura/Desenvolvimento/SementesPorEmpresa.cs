using System.Globalization;
using Bogus;
using ClezarERP.Domain.Entities.Comum;
using ClezarERP.Domain.Entities.Estoque;
using ClezarERP.Domain.Entities.Pessoas;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Services.Estoque;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Api.Infraestrutura.Desenvolvimento;

/// <summary>
/// Um tipo de dado de exemplo que se gera por empresa. O semeador percorre a lista de sementes: um cadastro novo ganha
/// sua semente aqui, sem mexer em quem semeia.
/// </summary>
public interface ISementePorEmpresa
{
    /// <summary>Quantos gerar por empresa (nome da empresa → quantidade), conforme as opções.</summary>
    IReadOnlyDictionary<string, int> QuantidadesDe(OpcoesDeSemente opcoes);

    /// <summary>A empresa já tem dados deste tipo? Então não se gera mais (a semente é idempotente).</summary>
    Task<bool> JaTemAsync(ClezarDbContext banco, CancellationToken ct);

    void Adicionar(ClezarDbContext banco, int quantidade);
}

public abstract class SementeDeEntidade<TEntidade> : ISementePorEmpresa
    where TEntidade : EntidadeTenant
{
    public abstract IReadOnlyDictionary<string, int> QuantidadesDe(OpcoesDeSemente opcoes);

    public Task<bool> JaTemAsync(ClezarDbContext banco, CancellationToken ct) => banco.Set<TEntidade>().AnyAsync(ct);

    public void Adicionar(ClezarDbContext banco, int quantidade) => banco.Set<TEntidade>().AddRange(Gerar(quantidade));

    public abstract List<TEntidade> Gerar(int quantidade);

    protected static string Telefone(Faker faker) => "41" + faker.Random.Int(900_000_000, 999_999_999).ToString(CultureInfo.InvariantCulture);
}

public sealed class SementeDeClientes : SementeDeEntidade<Cliente>
{
    public override IReadOnlyDictionary<string, int> QuantidadesDe(OpcoesDeSemente opcoes) => opcoes.ClientesPorEmpresa;

/// <summary>Clientes plausíveis (nomes, telefones e cidades brasileiros), sempre os mesmos para a mesma quantidade.</summary>
    public override List<Cliente> Gerar(int quantidade)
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
                    documento = DocumentosDeExemplo.CpfValido(faker.Random.Int(100_000_000, 999_999_999));
                }
                while (!cpfs.Add(documento));
            }

            clientes.Add(new Cliente
            {
                Nome = faker.Name.FullName(),
                Documento = documento,
                Telefone = Telefone(faker),
                Cidade = faker.Address.City(),
                Uf = faker.Address.StateAbbr(),
            });
        }

        return clientes;
    }
}

public sealed class SementeDeRevendedores : SementeDeEntidade<Revendedor>
{
    public override IReadOnlyDictionary<string, int> QuantidadesDe(OpcoesDeSemente opcoes) => opcoes.RevendedoresPorEmpresa;

/// <summary>Revendedores plausíveis, sempre os mesmos para a mesma quantidade (com outra sequência de nomes que os clientes).</summary>
    public override List<Revendedor> Gerar(int quantidade)
    {
        var faker = new Faker("pt_BR") { Random = new Randomizer(2027) };
        var cpfs = new HashSet<string>();
        var revendedores = new List<Revendedor>(quantidade);
        for (var i = 0; i < quantidade; i++)
        {
            string documento;
            do
            {
                documento = DocumentosDeExemplo.CpfValido(faker.Random.Int(100_000_000, 999_999_999));
            }
            while (!cpfs.Add(documento));

            revendedores.Add(new Revendedor
            {
                Nome = faker.Name.FullName(),
                Documento = documento,
                Telefone = Telefone(faker),
                Cidade = faker.Address.City(),
                Uf = faker.Address.StateAbbr(),
            });
        }

        return revendedores;
    }
}

public sealed class SementeDeFornecedores : SementeDeEntidade<Fornecedor>
{
    public override IReadOnlyDictionary<string, int> QuantidadesDe(OpcoesDeSemente opcoes) => opcoes.FornecedoresPorEmpresa;

/// <summary>Fornecedores plausíveis, sempre os mesmos para a mesma quantidade (com outra sequência de nomes).</summary>
    public override List<Fornecedor> Gerar(int quantidade)
    {
        var faker = new Faker("pt_BR") { Random = new Randomizer(2028) };
        var cpfs = new HashSet<string>();
        var fornecedores = new List<Fornecedor>(quantidade);
        for (var i = 0; i < quantidade; i++)
        {
            string documento;
            do
            {
                documento = DocumentosDeExemplo.CnpjValido(faker.Random.Int(10_000_000, 99_999_999));
            }
            while (!cpfs.Add(documento));

            fornecedores.Add(new Fornecedor
            {
                Nome = faker.Company.CompanyName(),
                Documento = documento,
                Telefone = Telefone(faker),
                Cidade = faker.Address.City(),
                Uf = faker.Address.StateAbbr(),
            });
        }

        return fornecedores;
    }
}

/// <summary>Cadastro com nome de exemplo: as primeiras <c>quantidade</c> da lista de nomes (no máximo os que ela tem).</summary>
public abstract class SementeDeCadastroComNome<TCadastro> : SementeDeEntidade<TCadastro>
    where TCadastro : CadastroComNome, new()
{
    protected abstract IReadOnlyList<string> Nomes { get; }

    public override List<TCadastro> Gerar(int quantidade) => [.. Nomes.Take(quantidade).Select(nome => new TCadastro { Nome = nome })];
}

public sealed class SementeDeMarcas : SementeDeCadastroComNome<Marca>
{
    protected override IReadOnlyList<string> Nomes { get; } = ["Sono Leve", "Dorme Bem", "Lua Cheia", "Nuvem", "Soneca", "Aconchego"];

    public override IReadOnlyDictionary<string, int> QuantidadesDe(OpcoesDeSemente opcoes) => opcoes.MarcasPorEmpresa;
}

public sealed class SementeDeColecoes : SementeDeCadastroComNome<Colecao>
{
    protected override IReadOnlyList<string> Nomes { get; } = ["Verão 2026", "Outono 2026", "Inverno 2026", "Primavera 2026", "Dia das Mães", "Natal"];

    public override IReadOnlyDictionary<string, int> QuantidadesDe(OpcoesDeSemente opcoes) => opcoes.ColecoesPorEmpresa;
}

public sealed class SementeDeComposicoes : SementeDeCadastroComNome<ClezarERP.Domain.Entities.Estoque.Composicao>
{
    protected override IReadOnlyList<string> Nomes { get; } = ["100% algodão", "96% algodão, 4% elastano", "100% viscose", "50% algodão, 50% poliéster", "Moletom flanelado"];

    public override IReadOnlyDictionary<string, int> QuantidadesDe(OpcoesDeSemente opcoes) => opcoes.ComposicoesPorEmpresa;
}

public sealed class SementeDeCategorias : SementeDeEntidade<Categoria>
{
    /// <summary>Nome e posição do pai na própria lista (nulo é raiz). O pai sempre vem antes dos filhos.</summary>
    private static readonly (string Nome, int? Pai)[] Arvore =
    [
        ("Feminino", null), ("Masculino", null), ("Infantil", null),
        ("Adulto", 0), ("Curto", 3), ("Longo", 3),
        ("Adulto", 1), ("Curto", 6), ("Longo", 6),
        ("Menina", 2), ("Menino", 2),
    ];

    public override IReadOnlyDictionary<string, int> QuantidadesDe(OpcoesDeSemente opcoes) => opcoes.CategoriasPorEmpresa;

    public override List<Categoria> Gerar(int quantidade)
    {
        var categorias = new List<Categoria>();
        foreach (var (nome, pai) in Arvore.Take(quantidade))
        {
            categorias.Add(new Categoria { Nome = nome, ParentId = pai is { } i ? categorias[i].Id : null });
        }

        return categorias;
    }
}

public sealed class SementeDeGrades : SementeDeEntidade<Grade>
{
    private static readonly (string Nome, string[] Tamanhos)[] Padrao =
    [
        ("Adulto", ["P", "M", "G", "GG"]),
        ("Infantil", ["2", "4", "6", "8", "10", "12"]),
    ];

    public override IReadOnlyDictionary<string, int> QuantidadesDe(OpcoesDeSemente opcoes) => opcoes.GradesPorEmpresa;

    public override List<Grade> Gerar(int quantidade) =>
        [.. Padrao.Take(quantidade).Select(g => new Grade { Nome = g.Nome, Tamanhos = [.. g.Tamanhos.Select((nome, ordem) => new Tamanho { Nome = nome, Ordem = ordem })] })];
}

/// <summary>
/// Produtos de exemplo, espalhados pelas marcas, categorias, coleções e grades que a empresa já tem (por isso entra depois
/// delas na lista de sementes). Cada um já nasce com os SKUs da grade.
/// </summary>
public sealed class SementeDeProdutos : ISementePorEmpresa
{
    private static readonly string[] Modelos = ["Pijama longo", "Pijama curto", "Pijama americano", "Camisola", "Short-doll", "Pijama de moletom"];

    private static readonly string[] Estampas = ["Listrado", "Xadrez", "Floral", "Poá", "Liso", "Estrelas", "Ursinhos", "Frutas"];

    public IReadOnlyDictionary<string, int> QuantidadesDe(OpcoesDeSemente opcoes) => opcoes.ProdutosPorEmpresa;

    public Task<bool> JaTemAsync(ClezarDbContext banco, CancellationToken ct) => banco.Produtos.AnyAsync(ct);

    public void Adicionar(ClezarDbContext banco, int quantidade)
    {
        ArgumentNullException.ThrowIfNull(banco);
        var marcas = banco.Marcas.AsNoTracking().OrderBy(m => m.Nome).ToList();
        var grades = banco.Grades.AsNoTracking().Include(g => g.Tamanhos).OrderBy(g => g.Nome).ToList();
        var categorias = banco.Categorias.AsNoTracking().OrderBy(c => c.Nome).ToList();
        var colecoes = banco.Colecoes.AsNoTracking().OrderBy(c => c.Nome).ToList();
        var composicoes = banco.Composicoes.AsNoTracking().OrderBy(c => c.Nome).ToList();
        if (marcas.Count == 0 || grades.Count == 0)
        {
            // Produto precisa de marca e de grade: sem elas não há o que semear.
            return;
        }

        var faker = new Faker("pt_BR") { Random = new Randomizer(2026) };
        for (var i = 0; i < quantidade; i++)
        {
            var grade = grades[i % grades.Count];
            var varejo = faker.Random.Int(59, 199) + 0.90m;
            var produto = new Produto
            {
                Referencia = $"R{1001 + i}",
                Nome = $"{Modelos[i % Modelos.Length]} {Estampas[i % Estampas.Length].ToLowerInvariant()}",
                MarcaId = marcas[i % marcas.Count].Id,
                CategoriaId = categorias.Count > 0 && i % 4 != 3 ? categorias[faker.Random.Int(0, categorias.Count - 1)].Id : null,
                ColecaoId = colecoes.Count > 0 && i % 3 != 2 ? colecoes[i % colecoes.Count].Id : null,
                ComposicaoId = composicoes.Count > 0 && i % 5 != 4 ? composicoes[i % composicoes.Count].Id : null,
                Fechado = i % 3 == 0,
                GradeId = grade.Id,
                PrecoVarejo = varejo,
                PrecoAtacado = Math.Round(varejo * 0.7m, 2),
                Custo = i % 5 == 0 ? null : Math.Round(varejo * 0.4m, 2),
            };
            banco.Produtos.Add(produto);
            foreach (var tamanho in grade.Tamanhos)
            {
                var sku = new Sku { ProdutoId = produto.Id, TamanhoId = tamanho.Id };
                banco.Skus.Add(sku);

                // Estoque inicial de exemplo (alguns tamanhos ficam zerados, para ver os dois casos).
                var pecas = faker.Random.Int(-8, 30);
                if (pecas > 0)
                {
                    RegistroDeMovimento.Aplicar(banco, null, sku.Id, TipoDeMovimentacao.EstoqueInicial, pecas, null);
                }
            }
        }
    }
}
