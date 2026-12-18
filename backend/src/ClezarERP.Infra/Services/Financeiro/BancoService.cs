using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Application.Financeiro.Bancos;
using ClezarERP.Domain.Textos;

namespace ClezarERP.Infra.Services.Financeiro;

/// <summary>Lista e busca bancos na lista em JSON do servidor (<see cref="IListaDeBancos"/>), na memória: são só algumas centenas.</summary>
public sealed class BancoService(IListaDeBancos lista) : IBancoService
{
    public Task<PaginaDeResultado<BancoResumoDto>> ListarAsync(ParametrosDeListagem parametros, CancellationToken ct)
    {
        IEnumerable<BancoDto> itens = lista.Todos();

        if (!string.IsNullOrWhiteSpace(parametros.Busca))
        {
            var busca = TextoParaComparar.Normalizar(parametros.Busca);
            itens = itens.Where(b => TextoParaComparar.Normalizar(b.Nome).Contains(busca, StringComparison.Ordinal) || b.Codigo.Contains(busca, StringComparison.Ordinal));
        }

        foreach (var filtro in parametros.FiltrosSolicitados())
        {
            var valor = TextoParaComparar.Normalizar(filtro.Valor);
            itens = filtro.Coluna switch
            {
                "codigo" => itens.Where(b => b.Codigo.Contains(valor, StringComparison.Ordinal)),
                "nome" => itens.Where(b => TextoParaComparar.Normalizar(b.Nome).Contains(valor, StringComparison.Ordinal)),
                _ => throw new ListagemInvalidaException("filtro", "Não é possível filtrar a lista por esse campo."),
            };
        }

        // Sem ordem pedida: pelo código, que é como se conhece o banco.
        var ordens = parametros.OrdensSolicitadas();
        IOrderedEnumerable<BancoDto>? ordenado = null;
        foreach (var ordem in ordens)
        {
            var desc = ordem.Direcao == DirecaoDeOrdem.Desc;
            Func<BancoDto, string> chave = ordem.Coluna switch
            {
                "codigo" => b => b.Codigo,
                "nome" => b => TextoParaComparar.Normalizar(b.Nome),
                _ => throw new ListagemInvalidaException("ordenar", "Não é possível ordenar a lista por esse campo."),
            };
            ordenado = ordenado is null
                ? (desc ? itens.OrderByDescending(chave, StringComparer.Ordinal) : itens.OrderBy(chave, StringComparer.Ordinal))
                : (desc ? ordenado.ThenByDescending(chave, StringComparer.Ordinal) : ordenado.ThenBy(chave, StringComparer.Ordinal));
        }

        var filtrados = (ordenado ?? itens.OrderBy(b => b.Codigo, StringComparer.Ordinal)).ToList();
        var pagina = filtrados.Skip(parametros.Deslocamento()).Take(parametros.Tamanho).Select(b => new BancoResumoDto(b.Id, b.Codigo, b.Nome)).ToList();
        return Task.FromResult(new PaginaDeResultado<BancoResumoDto>(pagina, filtrados.Count));
    }

    public Task<BancoDto?> ObterAsync(Guid id, CancellationToken ct) => Task.FromResult(lista.Obter(id));
}
