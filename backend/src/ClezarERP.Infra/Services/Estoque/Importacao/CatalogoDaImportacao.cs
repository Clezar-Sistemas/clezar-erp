using ClezarERP.Domain.Textos;
using ClezarERP.Infra.Data;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Estoque.Importacao;

/// <summary>
/// Um dos cadastros que a planilha cita pelo nome, com o que a empresa já tem nele. Num cadastro em árvore, o nome pode ser o caminho
/// ("Adulto&gt;Inverno&gt;Curto"); um nome sozinho vale a raiz de mesmo nome e, não havendo, o único registro com ele em qualquer nível.
/// </summary>
internal sealed class CadastroDaImportacao(FonteDeCadastro fonte)
{
    private static readonly char[] Niveis = ['>', '›'];

    private readonly Dictionary<string, List<RegistroDaFonte>> _porNome = new(StringComparer.OrdinalIgnoreCase);
    private readonly Dictionary<string, List<RegistroDaFonte>> _porCaminho = new(StringComparer.OrdinalIgnoreCase);
    private readonly Dictionary<Guid, (string Caminho, bool Ativo)> _caminhos = [];

    public FonteDeCadastro Fonte { get; } = fonte;

    public bool Criavel => Fonte.Criar is not null;

    /// <summary>Os níveis do que foi escrito: um só, fora de uma árvore.</summary>
    public string[] Partes(string nome) => Fonte.EmArvore ? nome.Split(Niveis, StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries) : [nome.Trim()];

    /// <summary>A forma única de escrever o nome ("Adulto &gt; Inverno" vira "Adulto&gt;Inverno").</summary>
    public string Canonico(string nome) => string.Join('>', Partes(nome));

    public void Carregar(IReadOnlyList<RegistroDaFonte> registros)
    {
        var porId = registros.ToDictionary(r => r.Id);
        foreach (var registro in registros)
        {
            var nomes = new List<string>();
            var ativo = true;
            for (var atual = registro; atual is not null && nomes.Count <= registros.Count; atual = atual.Pai is { } pai ? porId.GetValueOrDefault(pai) : null)
            {
                nomes.Insert(0, atual.Nome.Trim());
                ativo &= atual.Ativo;
            }

            Guardar(registro.Id, registro.Nome.Trim(), string.Join('>', nomes), ativo);
        }
    }

    /// <summary>O registro que a importação acabou de criar.</summary>
    public void Incluir(Guid id, string nome, Guid? pai) =>
        Guardar(id, nome, pai is { } p ? $"{_caminhos[p].Caminho}>{nome}" : nome, ativo: true);

    public IReadOnlyList<RegistroDaFonte> Achar(string nome)
    {
        var partes = Partes(nome);
        if (partes.Length > 1)
        {
            return NoCaminho(partes);
        }

        var chave = partes is [var so] ? so : "";
        return _porCaminho.TryGetValue(chave, out var raiz) ? raiz : _porNome.GetValueOrDefault(chave) ?? [];
    }

    public IReadOnlyList<RegistroDaFonte> NoCaminho(IEnumerable<string> partes) => _porCaminho.GetValueOrDefault(string.Join('>', partes)) ?? [];

    /// <summary>Os nomes (numa árvore, os caminhos) que se pode citar.</summary>
    public IEnumerable<string> Ativos => _caminhos.Values.Where(c => c.Ativo).Select(c => c.Caminho).Distinct(StringComparer.OrdinalIgnoreCase).Order(StringComparer.OrdinalIgnoreCase);

    public string? Parecido(string nome) => NomeParecido.Achar(Canonico(nome), Ativos);

    private void Guardar(Guid id, string nome, string caminho, bool ativo)
    {
        var registro = new RegistroDaFonte(id, nome, ativo);
        _caminhos[id] = (caminho, ativo);
        Somar(_porNome, nome, registro);
        Somar(_porCaminho, caminho, registro);
    }

    private static void Somar(Dictionary<string, List<RegistroDaFonte>> indice, string chave, RegistroDaFonte registro)
    {
        if (!indice.TryGetValue(chave, out var lista))
        {
            indice[chave] = lista = [];
        }

        lista.Add(registro);
    }
}

/// <summary>Os tamanhos de uma grade, na ordem, e o nome de cada um pela forma que vem no cabeçalho.</summary>
internal sealed record TamanhosDaGrade(IReadOnlyList<string> Nomes, Dictionary<string, string> PorCabecalho);

/// <summary>O que a empresa já tem cadastrado, lido uma vez por importação.</summary>
internal sealed class CatalogoDaImportacao
{
    public Dictionary<string, CadastroDaImportacao> Cadastros { get; } = new(StringComparer.Ordinal);

    public Dictionary<Guid, TamanhosDaGrade> Grades { get; } = [];

    public HashSet<string> Referencias { get; } = new(StringComparer.OrdinalIgnoreCase);

    public HashSet<string> NomesDeProdutos { get; } = new(StringComparer.Ordinal);

    public static async Task<CatalogoDaImportacao> CarregarAsync(ClezarDbContext db, FontesDeCadastro fontes, CancellationToken ct)
    {
        var c = new CatalogoDaImportacao();
        foreach (var fonte in fontes.Todas)
        {
            var cadastro = c.Cadastros[fonte.Chave] = new CadastroDaImportacao(fonte);
            cadastro.Carregar(await fonte.Carregar(ct));
        }

        foreach (var g in await db.Grades.AsNoTracking().Select(x => new { x.Id, Tamanhos = x.Tamanhos.OrderBy(t => t.Ordem).Select(t => t.Nome).ToList() }).ToListAsync(ct))
        {
            c.Grades[g.Id] = new TamanhosDaGrade(g.Tamanhos, g.Tamanhos.ToDictionary(LeitorDaImportacao.Normalizar, t => t));
        }

        foreach (var p in await db.Produtos.AsNoTracking().Select(x => new { x.Referencia, x.Nome }).ToListAsync(ct))
        {
            c.Referencias.Add(p.Referencia);
            c.NomesDeProdutos.Add(TextoParaComparar.Normalizar(p.Nome.Trim()));
        }

        return c;
    }
}
