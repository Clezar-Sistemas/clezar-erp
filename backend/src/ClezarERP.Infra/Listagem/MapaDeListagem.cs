using System.Linq.Expressions;
using ClezarERP.Application.Comum.Listagem;

namespace ClezarERP.Infra.Listagem;

/// <summary>
/// Declara o que uma listagem aceita: por quais colunas ordenar, quais filtros existem e em quais campos a
/// busca procura. Tudo que o cliente pedir fora desta lista é recusado com 400. O usuário nunca escolhe campo
/// de banco: só nomes que o endpoint publicou.
/// </summary>
public sealed class MapaDeListagem<T>
{
    private readonly Dictionary<string, Func<IQueryable<T>, DirecaoDeOrdem, IOrderedQueryable<T>>> _ordenacoes = new(StringComparer.OrdinalIgnoreCase);
    private readonly Dictionary<string, Func<IOrderedQueryable<T>, DirecaoDeOrdem, IOrderedQueryable<T>>> _ordenacoesSeguintes = new(StringComparer.OrdinalIgnoreCase);
    private readonly Dictionary<string, Func<string, Expression<Func<T, bool>>>> _filtros = new(StringComparer.OrdinalIgnoreCase);
    private readonly List<Expression<Func<T, string?>>> _camposDeBusca = [];
    private readonly List<Expression<Func<T, string?>>> _camposDeDigitos = [];
    private readonly Func<IQueryable<T>, IOrderedQueryable<T>> _desempate;
    private (string Coluna, DirecaoDeOrdem Direcao)? _ordemPadrao;

    /// <param name="desempate">Chave única (normalmente o Id) que mantém a ordem estável entre páginas quando há empate.</param>
    public MapaDeListagem(Expression<Func<T, Guid>> desempate)
    {
        ArgumentNullException.ThrowIfNull(desempate);
        _desempate = q => q.OrderBy(desempate);
        Desempate = desempate;
    }

    internal Expression<Func<T, Guid>> Desempate { get; }

    internal IReadOnlyList<Expression<Func<T, string?>>> CamposDeBusca => _camposDeBusca;

    internal IReadOnlyList<Expression<Func<T, string?>>> CamposDeDigitos => _camposDeDigitos;

    public IEnumerable<string> ColunasOrdenaveis => _ordenacoes.Keys;

    public IEnumerable<string> ColunasFiltraveis => _filtros.Keys;

    public MapaDeListagem<T> Busca(params Expression<Func<T, string?>>[] campos)
    {
        _camposDeBusca.AddRange(campos);
        return this;
    }

    /// <summary>
    /// Campos guardados só com dígitos (documento, telefone, CEP): quem digita "123.456" ou "(41) 9" acha pelo número,
    /// sem a máscara. Só vale para termos com pelo menos 3 dígitos.
    /// </summary>
    public MapaDeListagem<T> BuscaDigitos(params Expression<Func<T, string?>>[] campos)
    {
        _camposDeDigitos.AddRange(campos);
        return this;
    }

    public MapaDeListagem<T> Ordenavel<TChave>(string nome, Expression<Func<T, TChave>> chave, bool padrao = false, DirecaoDeOrdem direcaoPadrao = DirecaoDeOrdem.Asc)
    {
        ArgumentNullException.ThrowIfNull(chave);
        _ordenacoes[nome] = (consulta, direcao) => direcao == DirecaoDeOrdem.Asc ? consulta.OrderBy(chave) : consulta.OrderByDescending(chave);
        _ordenacoesSeguintes[nome] = (consulta, direcao) => direcao == DirecaoDeOrdem.Asc ? consulta.ThenBy(chave) : consulta.ThenByDescending(chave);
        if (padrao)
        {
            _ordemPadrao = (nome, direcaoPadrao);
        }

        return this;
    }

    /// <summary>Filtro por texto: contém, sem diferenciar maiúsculas nem acentos.</summary>
    public MapaDeListagem<T> FiltroTexto(string nome, Expression<Func<T, string?>> campo)
    {
        _filtros[nome] = valor => ConsultaDeTexto.Contem(campo, valor);
        return this;
    }

    /// <summary>
    /// Filtro por igualdade com conversão do texto (enum, bool, número...). Aceita vários valores separados por vírgula
    /// ("Aberta,Pronta"), e vale qualquer um deles. Valor que não converte vira 400.
    /// </summary>
    public MapaDeListagem<T> FiltroIgual<TValor>(string nome, Expression<Func<T, TValor>> campo, Func<string, (bool Ok, TValor Valor)> converter)
    {
        ArgumentNullException.ThrowIfNull(campo);
        ArgumentNullException.ThrowIfNull(converter);
        _filtros[nome] = texto =>
        {
            // Separar antes de converter: Enum.TryParse leria "Aberta,Pronta" como uma soma dos dois.
            var pedidos = texto.Split(',', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries);
            var iguais = (pedidos.Length == 0 ? [texto] : pedidos).Select(pedido =>
            {
                var (ok, valor) = converter(pedido);
                return ok
                    ? (Expression)Expression.Equal(campo.Body, Expression.Constant(valor, typeof(TValor)))
                    : throw new ListagemInvalidaException($"filtro.{nome}", $"Valor inválido para o filtro '{nome}': {pedido}.");
            });
            return Expression.Lambda<Func<T, bool>>(iguais.Aggregate(Expression.OrElse), campo.Parameters);
        };
        return this;
    }

    /// <summary>Filtro com condição própria, para o que não é "campo igual a valor" (ex.: produtos que têm um certo tamanho).</summary>
    public MapaDeListagem<T> Filtro(string nome, Func<string, Expression<Func<T, bool>>> condicao)
    {
        ArgumentNullException.ThrowIfNull(condicao);
        _filtros[nome] = condicao;
        return this;
    }

    internal IQueryable<T> AplicarFiltro(IQueryable<T> consulta, FiltroSolicitado filtro)
    {
        if (!_filtros.TryGetValue(filtro.Coluna, out var criar))
        {
            throw new ListagemInvalidaException("filtro", $"Não é possível filtrar por '{filtro.Coluna}'. Filtros disponíveis: {Lista(_filtros.Keys)}.");
        }

        return consulta.Where(criar(filtro.Valor));
    }

    internal IOrderedQueryable<T> AplicarOrdem(IQueryable<T> consulta, IReadOnlyList<OrdemSolicitada> pedidas)
    {
        var ordens = pedidas.Count > 0
            ? pedidas.Select(p => (p.Coluna, p.Direcao)).ToList()
            : _ordemPadrao is { } padrao ? [padrao] : [];

        IOrderedQueryable<T>? ordenada = null;
        foreach (var (coluna, direcao) in ordens)
        {
            if (!_ordenacoes.TryGetValue(coluna, out var ordenar))
            {
                throw new ListagemInvalidaException("ordenar", $"Não é possível ordenar por '{coluna}'. Colunas disponíveis: {Lista(_ordenacoes.Keys)}.");
            }

            // A primeira coluna abre a ordenação; as seguintes só desempatam a anterior (ThenBy).
            ordenada = ordenada is null ? ordenar(consulta, direcao) : _ordenacoesSeguintes[coluna](ordenada, direcao);
        }

        // Desempate fixo: sem ele, linhas com a mesma chave podem aparecer em duas páginas ou em nenhuma.
        return ordenada is null ? _desempate(consulta) : ordenada.ThenBy(Desempate);
    }

    private static string Lista(IEnumerable<string> nomes) => nomes.Any() ? string.Join(", ", nomes.Order(StringComparer.OrdinalIgnoreCase)) : "(nenhuma)";
}
