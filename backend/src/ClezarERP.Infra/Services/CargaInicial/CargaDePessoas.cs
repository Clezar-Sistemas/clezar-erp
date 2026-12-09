using ClezarERP.Application.CargaInicial;
using ClezarERP.Application.Pessoas;
using ClezarERP.Application.Pessoas.Clientes;
using ClezarERP.Application.Pessoas.Revendedores;
using ClezarERP.Infra.Data;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.CargaInicial;

/// <summary>Clientes e revendedores: mesmas colunas e mesma regra. Nome que já existe é erro, para importar duas vezes não duplicar.</summary>
public abstract class CargaDePessoas(ClezarDbContext db) : ICargaDePlanilha
{
    private static readonly string[] Endereco = ["documento", "telefone", "email", "cep", "logradouro", "numero", "complemento", "bairro", "cidade", "uf", "observacao"];

    protected ClezarDbContext Db { get; } = db;

    public abstract TipoDeCarga Tipo { get; }

    public IReadOnlyList<string> Obrigatorias => ["nome"];

    public virtual IReadOnlyList<string> Opcionais => Endereco;

    protected abstract IQueryable<ItemNomeado> Existentes { get; }

    /// <returns>Nulo se gravou; senão, o motivo.</returns>
    protected abstract Task<FalhaPessoa?> CriarAsync(string nome, LinhaDeCarga linha, CancellationToken ct);

    public async Task<int> ImportarAsync(IReadOnlyList<LinhaDeCarga> linhas, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(linhas);
        var existentes = await IndicePorNome.CarregarAsync(Existentes, ct);
        var daPlanilha = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var criados = 0;
        foreach (var linha in linhas)
        {
            if (linha.Obrigatorio("nome") is not { } nome)
            {
                continue;
            }

            if (nome.Length > 150)
            {
                linha.Erro("nome", "O nome passa de 150 letras.");
                continue;
            }

            if (existentes.Contem(nome) || !daPlanilha.Add(nome))
            {
                linha.Erro("nome", $"{nome} já está cadastrado ou repetido na planilha.");
                continue;
            }

            try
            {
                if (await CriarAsync(nome, linha, ct) is not null)
                {
                    linha.Erro("documento", "Este documento já é de outro cadastro.");
                    continue;
                }

                criados++;
            }
            catch (DbUpdateException)
            {
                // Depois de um erro do banco a transação não aceita mais nada.
                linha.Erro(null, "Há campo comprido demais nesta linha.");
                break;
            }
            finally
            {
                Db.ChangeTracker.Clear();
            }
        }

        return criados;
    }
}

public sealed class CargaDeClientes(ClezarDbContext db, IClienteService clientes) : CargaDePessoas(db)
{
    public override TipoDeCarga Tipo => TipoDeCarga.Clientes;

    protected override IQueryable<ItemNomeado> Existentes => Db.Clientes.AsNoTracking().Select(c => new ItemNomeado(c.Id, c.Nome));

    protected override async Task<FalhaPessoa?> CriarAsync(string nome, LinhaDeCarga linha, CancellationToken ct) =>
        (await clientes.CriarAsync(new ClienteRequest(nome, linha.Texto("documento"), linha.Texto("telefone"), linha.Texto("email"), linha.Texto("cep"), linha.Texto("logradouro"), linha.Texto("numero"), linha.Texto("complemento"), linha.Texto("bairro"), linha.Texto("cidade"), linha.Texto("uf")?.ToUpperInvariant(), null, null, linha.Texto("observacao"), null), ct)).Falha;
}

public sealed class CargaDeRevendedores(ClezarDbContext db, IRevendedorService revendedores) : CargaDePessoas(db)
{
    public override TipoDeCarga Tipo => TipoDeCarga.Revendedores;

    public override IReadOnlyList<string> Opcionais => [.. base.Opcionais, "comissao"];

    protected override IQueryable<ItemNomeado> Existentes => Db.Revendedores.AsNoTracking().Select(r => new ItemNomeado(r.Id, r.Nome));

    protected override async Task<FalhaPessoa?> CriarAsync(string nome, LinhaDeCarga linha, CancellationToken ct)
    {
        var comissao = linha.Valor("comissao");
        if (comissao > 100)
        {
            linha.Erro("comissao", "A comissão vai de 0 a 100.");
            return null;
        }

        return (await revendedores.CriarAsync(new RevendedorRequest(nome, linha.Texto("documento"), linha.Texto("telefone"), linha.Texto("email"), linha.Texto("cep"), linha.Texto("logradouro"), linha.Texto("numero"), linha.Texto("complemento"), linha.Texto("bairro"), linha.Texto("cidade"), linha.Texto("uf")?.ToUpperInvariant(), null, null, linha.Texto("observacao"), null, comissao), ct)).Falha;
    }
}
