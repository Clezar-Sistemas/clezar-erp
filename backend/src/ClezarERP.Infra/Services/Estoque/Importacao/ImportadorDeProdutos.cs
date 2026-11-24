using System.Globalization;
using System.Text;
using ClezarERP.Application.Estoque.Categorias;
using ClezarERP.Application.Estoque.Colecoes;
using ClezarERP.Application.Estoque.Composicoes;
using ClezarERP.Application.Estoque.Importacao;
using ClezarERP.Application.Estoque.Marcas;
using ClezarERP.Application.Estoque.Produtos;
using ClezarERP.Infra.Data;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Estoque.Importacao;

/// <summary>
/// Importa produtos de uma planilha. A validação é a do cadastro: cada linha passa pelo mesmo <see cref="IProdutoService"/> que a tela usa,
/// dentro de uma transação que só é confirmada se **todas** as linhas valem e não se pediu só validar. Com qualquer erro (ou só validando),
/// a transação é desfeita, inclusive as marcas, categorias, coleções e composições criadas pelo caminho.
/// </summary>
public sealed class ImportadorDeProdutos(
    ClezarDbContext db,
    IProdutoService produtos,
    IMarcaService marcas,
    ICategoriaService categorias,
    IColecaoService colecoes,
    IComposicaoService composicoes) : IImportadorDeProdutos
{
    public const int MaximoDeLinhas = 2000;
    private const int MaximoDeBytes = 5 * 1024 * 1024;
    private const string PrefixoDoEstoque = "estoque_";

    private static readonly string[] Obrigatorias = ["nome", "marca", "grade", "preco_varejo", "preco_atacado"];
    private static readonly string[] Opcionais = ["referencia", "categoria", "colecao", "composicao", "fechado", "custo"];

    public async Task<ResultadoDeImportacao> ImportarAsync(ImportacaoDeProdutosRequest dados, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(dados);

        byte[] bytes;
        try
        {
            // Antes de decodificar: um texto gigante não deve alocar o arquivo inteiro só para ser recusado.
            if ((dados.DadosBase64?.Length ?? 0) > (MaximoDeBytes / 3 * 4) + 8)
            {
                return Recusada($"O arquivo passa de {MaximoDeBytes / (1024 * 1024)} MB.");
            }

            bytes = Convert.FromBase64String(dados.DadosBase64 ?? "");
        }
        catch (FormatException)
        {
            return Recusada("O arquivo não pôde ser lido.");
        }

        if (bytes.Length == 0)
        {
            return Recusada("O arquivo está vazio.");
        }

        if (bytes.Length > MaximoDeBytes)
        {
            return Recusada($"O arquivo passa de {MaximoDeBytes / (1024 * 1024)} MB.");
        }

        IReadOnlyList<LinhaDaPlanilha> linhas;
        try
        {
            linhas = LeitorDePlanilha.Ler(dados.NomeDoArquivo, bytes);
        }
        catch (PlanilhaInvalidaException ex)
        {
            return Recusada(ex.Message);
        }

        if (linhas.Count == 0)
        {
            return Recusada("A planilha está vazia.");
        }

        var colunas = linhas[0].Celulas.Select(Normalizar).ToList();
        if (CabecalhoInvalido(colunas) is { } problemaDoCabecalho)
        {
            return Recusada(problemaDoCabecalho);
        }

        var corpo = linhas.Skip(1).ToList();
        if (corpo.Count == 0)
        {
            return Recusada("A planilha só tem o cabeçalho: não há nenhum produto.");
        }

        if (corpo.Count > MaximoDeLinhas)
        {
            return Recusada($"A planilha tem {corpo.Count} linhas de produto; o limite é {MaximoDeLinhas}. Divida em mais de um arquivo.");
        }

        var erros = new List<ErroDaImportacaoDto>();
        var criados = new Contagem();
        var importados = 0;

        await using var transacao = await db.Database.BeginTransactionAsync(ct);
        try
        {
            var catalogo = await CarregarCatalogoAsync(ct);
            var referenciasDaPlanilha = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

            foreach (var linha in corpo)
            {
                var antes = erros.Count;
                var leitura = Ler(linha, colunas, catalogo, referenciasDaPlanilha, erros);
                if (leitura is null || erros.Count > antes)
                {
                    continue;
                }

                var pedido = await MontarPedidoAsync(leitura, catalogo, criados, erros, linha.Numero, ct);
                if (pedido is null)
                {
                    continue;
                }

                var resultado = await produtos.CriarAsync(pedido, ct);
                if (resultado.Sucesso)
                {
                    importados++;
                }
                else
                {
                    erros.Add(new ErroDaImportacaoDto(linha.Numero, null, MensagemDe(resultado.Falha!.Value)));
                }
            }

            var aplicar = erros.Count == 0 && !dados.ApenasValidar;
            if (aplicar)
            {
                await transacao.CommitAsync(ct);
            }
            else
            {
                await transacao.RollbackAsync(ct);
            }

            db.ChangeTracker.Clear();
            return new ResultadoDeImportacao(
                new ResultadoDaImportacaoDto(corpo.Count, erros.Count == 0 ? importados : corpo.Count - erros.Where(e => e.Linha > 0).Select(e => e.Linha).Distinct().Count(), aplicar, criados.Para(aplicar), erros),
                null);
        }
        catch (DbUpdateException)
        {
            // Uma violação do banco (duas linhas com a mesma referência, por exemplo) aborta a transação inteira: nada foi gravado.
            db.ChangeTracker.Clear();
            erros.Add(new ErroDaImportacaoDto(0, null, "O banco recusou a gravação (provavelmente uma referência repetida). Nada foi importado."));
            return new ResultadoDeImportacao(new ResultadoDaImportacaoDto(corpo.Count, 0, false, new CriadosNaImportacaoDto(0, 0, 0, 0), erros), null);
        }
    }

    private static ResultadoDeImportacao Recusada(string mensagem) => new(null, mensagem);

    private const string Acentuadas = "áàâãäåçéèêëíìîïñóòôõöúùûüýÿ";
    private const string SemAcento = "aaaaaaceeeeiiiinooooouuuuyy";

    /// <summary>
    /// Nome da coluna sem acento, em minúsculas e com "_" no lugar de espaços e símbolos: "Preço Varejo" vira "preco_varejo". O acento sai por
    /// um mapa fixo, e não por <c>Normalize</c>: o container do servidor (Alpine) roda o .NET sem ICU, onde a normalização não decompõe nada.
    /// </summary>
    internal static string Normalizar(string texto)
    {
        var sem = new StringBuilder();
        foreach (var original in (texto ?? "").ToLowerInvariant())
        {
            var posicao = Acentuadas.IndexOf(original, StringComparison.Ordinal);
            var c = posicao >= 0 ? SemAcento[posicao] : original;
            sem.Append(char.IsAsciiLetterOrDigit(c) ? c : '_');
        }

        return string.Join('_', sem.ToString().Split('_', StringSplitOptions.RemoveEmptyEntries));
    }

    private static string? CabecalhoInvalido(List<string> colunas)
    {
        var faltam = Obrigatorias.Where(o => !colunas.Contains(o)).ToList();
        if (faltam.Count > 0)
        {
            return $"Faltam colunas no cabeçalho: {string.Join(", ", faltam)}.";
        }

        var repetidas = colunas.Where(c => c.Length > 0).GroupBy(c => c).Where(g => g.Count() > 1).Select(g => g.Key).ToList();
        if (repetidas.Count > 0)
        {
            return $"Há colunas repetidas no cabeçalho: {string.Join(", ", repetidas)}.";
        }

        var desconhecidas = colunas.Where(c => c.Length > 0 && !Obrigatorias.Contains(c) && !Opcionais.Contains(c) && !(c.StartsWith(PrefixoDoEstoque, StringComparison.Ordinal) && c.Length > PrefixoDoEstoque.Length)).ToList();
        return desconhecidas.Count > 0 ? $"Coluna desconhecida no cabeçalho: {string.Join(", ", desconhecidas)}." : null;
    }

    private sealed class Contagem
    {
        public int Marcas { get; set; }

        public int Categorias { get; set; }

        public int Colecoes { get; set; }

        public int Composicoes { get; set; }

        public CriadosNaImportacaoDto Para(bool aplicada) => aplicada ? new CriadosNaImportacaoDto(Marcas, Categorias, Colecoes, Composicoes) : new CriadosNaImportacaoDto(0, 0, 0, 0);
    }

    private sealed record Item(Guid Id, bool Ativo);

    private sealed class Catalogo
    {
        public Dictionary<string, Item> Marcas { get; } = new(StringComparer.OrdinalIgnoreCase);

        public Dictionary<string, List<Item>> Categorias { get; } = new(StringComparer.OrdinalIgnoreCase);

        public Dictionary<string, Item> Colecoes { get; } = new(StringComparer.OrdinalIgnoreCase);

        public Dictionary<string, Item> Composicoes { get; } = new(StringComparer.OrdinalIgnoreCase);

        public Dictionary<string, (Guid Id, bool Ativo, Dictionary<string, string> Tamanhos)> Grades { get; } = new(StringComparer.OrdinalIgnoreCase);

        public HashSet<string> Referencias { get; } = new(StringComparer.OrdinalIgnoreCase);
    }

    private async Task<Catalogo> CarregarCatalogoAsync(CancellationToken ct)
    {
        var c = new Catalogo();
        foreach (var m in await db.Marcas.AsNoTracking().Select(x => new { x.Id, x.Nome, x.Ativo }).ToListAsync(ct))
        {
            c.Marcas[m.Nome.Trim()] = new Item(m.Id, m.Ativo);
        }

        foreach (var m in await db.Colecoes.AsNoTracking().Select(x => new { x.Id, x.Nome, x.Ativo }).ToListAsync(ct))
        {
            c.Colecoes[m.Nome.Trim()] = new Item(m.Id, m.Ativo);
        }

        foreach (var m in await db.Composicoes.AsNoTracking().Select(x => new { x.Id, x.Nome, x.Ativo }).ToListAsync(ct))
        {
            c.Composicoes[m.Nome.Trim()] = new Item(m.Id, m.Ativo);
        }

        foreach (var m in await db.Categorias.AsNoTracking().Select(x => new { x.Id, x.Nome, x.Ativo }).ToListAsync(ct))
        {
            if (!c.Categorias.TryGetValue(m.Nome.Trim(), out var lista))
            {
                lista = [];
                c.Categorias[m.Nome.Trim()] = lista;
            }

            lista.Add(new Item(m.Id, m.Ativo));
        }

        foreach (var g in await db.Grades.AsNoTracking().Select(x => new { x.Id, x.Nome, x.Ativo, Tamanhos = x.Tamanhos.Select(t => t.Nome).ToList() }).ToListAsync(ct))
        {
            c.Grades[g.Nome.Trim()] = (g.Id, g.Ativo, g.Tamanhos.ToDictionary(Normalizar, t => t));
        }

        foreach (var r in await db.Produtos.AsNoTracking().Select(x => x.Referencia).ToListAsync(ct))
        {
            c.Referencias.Add(r);
        }

        return c;
    }

    /// <summary>Uma linha lida e conferida na forma (números, sim/não, grade existente), ainda sem tocar no banco.</summary>
    private sealed record Leitura(string Referencia, string Nome, string Marca, string? Categoria, string? Colecao, string? Composicao, bool Fechado, (Guid Id, bool Ativo, Dictionary<string, string> Tamanhos) Grade, decimal PrecoVarejo, decimal PrecoAtacado, decimal? Custo, List<EstoqueInicialRequest> Estoque);

    private static Leitura? Ler(LinhaDaPlanilha linha, List<string> colunas, Catalogo catalogo, HashSet<string> referenciasDaPlanilha, List<ErroDaImportacaoDto> erros)
    {
        string Celula(string coluna)
        {
            var i = colunas.IndexOf(coluna);
            return i >= 0 && i < linha.Celulas.Count ? linha.Celulas[i] : "";
        }

        void Erro(string coluna, string mensagem) => erros.Add(new ErroDaImportacaoDto(linha.Numero, coluna, mensagem));

        var referencia = Celula("referencia");
        if (referencia.Length > 30)
        {
            Erro("referencia", "A referência tem no máximo 30 letras.");
        }
        else if (referencia.Length > 0 && (catalogo.Referencias.Contains(referencia) || !referenciasDaPlanilha.Add(referencia)))
        {
            Erro("referencia", catalogo.Referencias.Contains(referencia) ? $"A referência {referencia} já existe." : $"A referência {referencia} aparece mais de uma vez na planilha.");
        }

        var nome = Celula("nome");
        if (nome.Length is 0 or > 150)
        {
            Erro("nome", nome.Length == 0 ? "Informe o nome." : "O nome tem no máximo 150 letras.");
        }

        var marca = Celula("marca");
        if (marca.Length == 0)
        {
            Erro("marca", "Informe a marca.");
        }
        else if (catalogo.Marcas.TryGetValue(marca, out var m) && !m.Ativo)
        {
            Erro("marca", $"A marca {marca} está desativada.");
        }

        var categoria = Celula("categoria");
        if (categoria.Length > 0 && catalogo.Categorias.TryGetValue(categoria, out var cs) && (cs.Count > 1 || !cs[0].Ativo))
        {
            Erro("categoria", cs.Count > 1 ? $"Há mais de uma categoria chamada {categoria}: use um nome único." : $"A categoria {categoria} está desativada.");
        }

        var colecao = Celula("colecao");
        if (colecao.Length > 0 && catalogo.Colecoes.TryGetValue(colecao, out var co) && !co.Ativo)
        {
            Erro("colecao", $"A coleção {colecao} está desativada.");
        }

        var composicao = Celula("composicao");
        if (composicao.Length > 0 && catalogo.Composicoes.TryGetValue(composicao, out var cp) && !cp.Ativo)
        {
            Erro("composicao", $"A composição {composicao} está desativada.");
        }

        var fechado = SimOuNao(Celula("fechado"));
        if (fechado is null)
        {
            Erro("fechado", "Use sim ou não.");
        }

        (Guid Id, bool Ativo, Dictionary<string, string> Tamanhos) grade = default;
        var nomeDaGrade = Celula("grade");
        if (nomeDaGrade.Length == 0)
        {
            Erro("grade", "Informe a grade.");
        }
        else if (!catalogo.Grades.TryGetValue(nomeDaGrade, out grade))
        {
            Erro("grade", $"A grade {nomeDaGrade} não existe: cadastre a grade antes de importar.");
        }
        else if (!grade.Ativo)
        {
            Erro("grade", $"A grade {nomeDaGrade} está desativada.");
        }

        var varejo = Dinheiro(Celula("preco_varejo"), obrigatorio: true, out var erroVarejo);
        if (erroVarejo is not null)
        {
            Erro("preco_varejo", erroVarejo);
        }

        var atacado = Dinheiro(Celula("preco_atacado"), obrigatorio: true, out var erroAtacado);
        if (erroAtacado is not null)
        {
            Erro("preco_atacado", erroAtacado);
        }

        var custo = Dinheiro(Celula("custo"), obrigatorio: false, out var erroCusto);
        if (erroCusto is not null)
        {
            Erro("custo", erroCusto);
        }

        var estoque = new List<EstoqueInicialRequest>();
        foreach (var coluna in colunas.Where(c => c.StartsWith(PrefixoDoEstoque, StringComparison.Ordinal)))
        {
            var texto = Celula(coluna);
            if (texto.Length == 0)
            {
                continue;
            }

            if (!int.TryParse(texto.Replace(",0", "", StringComparison.Ordinal).Replace(".0", "", StringComparison.Ordinal), NumberStyles.None, CultureInfo.InvariantCulture, out var quantidade) || quantidade > 99_999)
            {
                Erro(coluna, "A quantidade em estoque é um número inteiro de 0 a 99999.");
                continue;
            }

            if (quantidade == 0)
            {
                continue;
            }

            if (grade.Tamanhos is null || !grade.Tamanhos.TryGetValue(coluna[PrefixoDoEstoque.Length..], out var tamanho))
            {
                if (grade.Tamanhos is not null)
                {
                    Erro(coluna, $"A grade {nomeDaGrade} não tem o tamanho {coluna[PrefixoDoEstoque.Length..].ToUpperInvariant()}.");
                }

                continue;
            }

            estoque.Add(new EstoqueInicialRequest(tamanho, quantidade));
        }

        return fechado is null || varejo is null || atacado is null ? null : new Leitura(referencia, nome, marca, categoria.Length > 0 ? categoria : null, colecao.Length > 0 ? colecao : null, composicao.Length > 0 ? composicao : null, fechado.Value, grade, varejo.Value, atacado.Value, custo, estoque);
    }

    /// <summary>Cria o que a planilha cita e ainda não existe (marca, categoria, coleção, composição) e monta o pedido do produto.</summary>
    private async Task<ProdutoRequest?> MontarPedidoAsync(Leitura l, Catalogo catalogo, Contagem criados, List<ErroDaImportacaoDto> erros, int numeroDaLinha, CancellationToken ct)
    {
        var marcaId = await ObterOuCriarAsync(l.Marca, catalogo.Marcas, async nome => (await marcas.CriarAsync(new MarcaRequest(nome, null), ct)).Valor?.Id, () => criados.Marcas++);
        Guid? categoriaId = null;
        if (l.Categoria is not null)
        {
            if (catalogo.Categorias.TryGetValue(l.Categoria, out var existentes))
            {
                categoriaId = existentes[0].Id;
            }
            else
            {
                var criada = (await categorias.CriarAsync(new CategoriaRequest(l.Categoria, null, null), ct)).Valor?.Id;
                if (criada is { } id)
                {
                    catalogo.Categorias[l.Categoria] = [new Item(id, true)];
                    criados.Categorias++;
                    categoriaId = id;
                }
            }
        }

        var colecaoId = l.Colecao is null ? null : await ObterOuCriarAsync(l.Colecao, catalogo.Colecoes, async nome => (await colecoes.CriarAsync(new ColecaoRequest(nome, null), ct)).Valor?.Id, () => criados.Colecoes++);
        var composicaoId = l.Composicao is null ? null : await ObterOuCriarAsync(l.Composicao, catalogo.Composicoes, async nome => (await composicoes.CriarAsync(new ComposicaoRequest(nome, null), ct)).Valor?.Id, () => criados.Composicoes++);

        if (marcaId is null || (l.Categoria is not null && categoriaId is null) || (l.Colecao is not null && colecaoId is null) || (l.Composicao is not null && composicaoId is null))
        {
            erros.Add(new ErroDaImportacaoDto(numeroDaLinha, null, "Não foi possível criar a marca, a categoria, a coleção ou a composição desta linha."));
            return null;
        }

        return new ProdutoRequest(l.Referencia, l.Nome, marcaId.Value, categoriaId, colecaoId, composicaoId, l.Fechado, l.Grade.Id, l.PrecoVarejo, l.PrecoAtacado, l.Custo, l.Estoque, null);
    }

    private static async Task<Guid?> ObterOuCriarAsync(string nome, Dictionary<string, Item> existentes, Func<string, Task<Guid?>> criar, Action contar)
    {
        if (existentes.TryGetValue(nome, out var item))
        {
            return item.Id;
        }

        var id = await criar(nome);
        if (id is { } criado)
        {
            existentes[nome] = new Item(criado, true);
            contar();
        }

        return id;
    }

    private static bool? SimOuNao(string texto) => texto.Trim().ToLowerInvariant() switch
    {
        "" or "n" or "nao" or "não" or "0" or "false" or "falso" or "aberto" or "aberta" => false,
        "s" or "sim" or "1" or "true" or "verdadeiro" or "x" or "fechado" or "fechada" => true,
        _ => null,
    };

    /// <summary>Dinheiro à brasileira ("12,50", "1.234,50") ou com ponto decimal ("12.5"): até 2 casas, de 0 a 999.999,99.</summary>
    private static decimal? Dinheiro(string texto, bool obrigatorio, out string? erro)
    {
        erro = null;
        var t = texto.Trim().Replace("R$", "", StringComparison.OrdinalIgnoreCase).Replace(" ", "", StringComparison.Ordinal);
        if (t.Length == 0)
        {
            if (obrigatorio)
            {
                erro = "Informe o valor.";
            }

            return null;
        }

        t = t.Contains(',', StringComparison.Ordinal) ? t.Replace(".", "", StringComparison.Ordinal).Replace(',', '.') : t;
        if (!decimal.TryParse(t, NumberStyles.AllowDecimalPoint, CultureInfo.InvariantCulture, out var valor) || valor < 0 || valor > 999_999.99m || valor != decimal.Round(valor, 2))
        {
            erro = "O valor deve ser de 0 a 999.999,99, com até 2 casas.";
            return null;
        }

        return valor;
    }

    private static string MensagemDe(FalhaDeProduto falha) => falha switch
    {
        FalhaDeProduto.ReferenciaEmUso => "A referência já está em uso.",
        FalhaDeProduto.MarcaInvalida => "A marca não existe ou está desativada.",
        FalhaDeProduto.CategoriaInvalida => "A categoria não existe ou está desativada.",
        FalhaDeProduto.ColecaoInvalida => "A coleção não existe ou está desativada.",
        FalhaDeProduto.ComposicaoInvalida => "A composição não existe ou está desativada.",
        FalhaDeProduto.GradeInvalida => "A grade não existe ou está desativada.",
        FalhaDeProduto.EstoqueInicialInvalido => "O estoque informado não bate com os tamanhos da grade.",
        _ => "O produto não pôde ser criado.",
    };
}
