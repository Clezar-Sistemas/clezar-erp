using ClezarERP.Application.CargaInicial;
using ClezarERP.Application.Financeiro.Titulos;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Services.Comum;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.CargaInicial;

/// <summary>O que os clientes e revendedores ainda devem: uma linha por parcela em aberto.</summary>
public sealed class CargaDeContasAReceber(ClezarDbContext db, IContaReceberService contas, TimeProvider relogio) : ICargaDePlanilha
{
    public TipoDeCarga Tipo => TipoDeCarga.ContasAReceber;

    public IReadOnlyList<string> Obrigatorias => ["descricao", "valor", "vencimento"];

    public IReadOnlyList<string> Opcionais => ["cliente", "revendedor", "emissao", "observacao"];

    public async Task<int> ImportarAsync(IReadOnlyList<LinhaDeCarga> linhas, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(linhas);
        var clientes = await IndicePorNome.CarregarAsync(db.Clientes.AsNoTracking().Select(c => new ItemNomeado(c.Id, c.Nome)), ct);
        var revendedores = await IndicePorNome.CarregarAsync(db.Revendedores.AsNoTracking().Select(r => new ItemNomeado(r.Id, r.Nome)), ct);
        var criados = 0;
        foreach (var linha in linhas)
        {
            var (cliente, revendedor) = (linha.Texto("cliente"), linha.Texto("revendedor"));
            if ((cliente is null) == (revendedor is null))
            {
                linha.Erro("cliente", "Preencha o cliente ou o revendedor (um dos dois).");
                continue;
            }

            var clienteId = cliente is null ? null : clientes.Achar(linha, "cliente", cliente, "cliente");
            var revendedorId = revendedor is null ? null : revendedores.Achar(linha, "revendedor", revendedor, "revendedor");
            var descricao = linha.Obrigatorio("descricao");
            var valor = linha.ValorPositivo("valor");
            var vencimento = linha.DataObrigatoria("vencimento");
            var emissao = linha.Data("emissao");
            if ((clienteId is null && revendedorId is null) || descricao is null || valor is null || vencimento is null)
            {
                continue;
            }

            var hoje = RelogioDoBrasil.Hoje(relogio);
            var resultado = await contas.CriarAsync(
                new ContaReceberRequest(clienteId, revendedorId, descricao, valor.Value, 1, emissao ?? (vencimento < hoje ? vencimento.Value : hoje), vencimento, null, null, null, linha.Texto("observacao")), ct);
            if (resultado.Sucesso)
            {
                criados++;
            }
            else
            {
                linha.Erro(resultado.Campo, resultado.Mensagem ?? "A conta não pôde ser criada.");
            }

            db.ChangeTracker.Clear();
        }

        return criados;
    }
}

/// <summary>O que a empresa ainda deve: uma linha por parcela em aberto. A categoria precisa existir.</summary>
public sealed class CargaDeContasAPagar(ClezarDbContext db, IContaPagarService contas, TimeProvider relogio) : ICargaDePlanilha
{
    public TipoDeCarga Tipo => TipoDeCarga.ContasAPagar;

    public IReadOnlyList<string> Obrigatorias => ["descricao", "valor", "vencimento", "categoria"];

    public IReadOnlyList<string> Opcionais => ["fornecedor", "emissao", "observacao"];

    public async Task<int> ImportarAsync(IReadOnlyList<LinhaDeCarga> linhas, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(linhas);
        var categorias = await IndicePorNome.CarregarAsync(db.CategoriasFinanceiras.AsNoTracking().Select(c => new ItemNomeado(c.Id, c.Nome)), ct);
        var fornecedores = await IndicePorNome.CarregarAsync(db.Fornecedores.AsNoTracking().Select(f => new ItemNomeado(f.Id, f.Nome)), ct);
        var criados = 0;
        foreach (var linha in linhas)
        {
            var categoria = linha.Obrigatorio("categoria");
            var categoriaId = categoria is null ? null : categorias.Achar(linha, "categoria", categoria, "categoria financeira");
            var fornecedor = linha.Texto("fornecedor");
            var fornecedorId = fornecedor is null ? null : fornecedores.Achar(linha, "fornecedor", fornecedor, "fornecedor");
            var descricao = linha.Obrigatorio("descricao");
            var valor = linha.ValorPositivo("valor");
            var vencimento = linha.DataObrigatoria("vencimento");
            var emissao = linha.Data("emissao");
            if (categoriaId is null || (fornecedor is not null && fornecedorId is null) || descricao is null || valor is null || vencimento is null)
            {
                continue;
            }

            var hoje = RelogioDoBrasil.Hoje(relogio);
            var resultado = await contas.CriarAsync(
                new ContaPagarRequest(fornecedorId, descricao, valor.Value, 1, emissao ?? (vencimento < hoje ? vencimento.Value : hoje), vencimento, null, categoriaId.Value, linha.Texto("observacao")), ct);
            if (resultado.Sucesso)
            {
                criados++;
            }
            else
            {
                linha.Erro(resultado.Campo, resultado.Mensagem ?? "A conta não pôde ser criada.");
            }

            db.ChangeTracker.Clear();
        }

        return criados;
    }
}
