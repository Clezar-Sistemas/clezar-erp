using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Application.Estoque.Grades;
using ClezarERP.Domain.Entities.Estoque;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Listagem;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace ClezarERP.Infra.Services.Estoque;

/// <summary>
/// Grades e seus tamanhos, gravados juntos: quem edita manda a grade inteira (nome e lista de tamanhos, na ordem). A versão
/// é a da grade, e mexer só nos tamanhos também conta como alterar a grade, para duas edições em paralelo não se
/// sobreporem. Os nomes únicos (grade por empresa, tamanho por grade) são garantidos pelos índices da migration.
/// </summary>
public sealed class GradeService(ClezarDbContext db) : IGradeService
{
    private const string IndiceDoNomeDoTamanho = "ix_tamanhos_grade_id_nome";

    private static readonly MapaDeListagem<Grade> Mapa = new MapaDeListagem<Grade>(g => g.Id)
        .Busca(g => g.Nome)
        .Ordenavel("nome", g => g.Nome, padrao: true)
        .Ordenavel("ativo", g => g.Ativo)
        .Ordenavel("criadoEm", g => g.CriadoEm)
        .FiltroTexto("nome", g => g.Nome)
        .FiltroIgual("ativo", g => g.Ativo, ConversoresDeFiltro.Booleano);

    public async Task<PaginaDeResultado<GradeResumoDto>> ListarAsync(ParametrosDeListagem parametros, CancellationToken ct)
    {
        var pagina = await db.Grades.AsNoTracking().ListarAsync(Mapa, parametros, g => new LinhaDeGrade(g.Id, g.Nome, g.Ativo), ct);

        // Os tamanhos da página vêm em uma segunda consulta, na ordem da grade (não dá para juntar texto no SQL da listagem).
        var ids = pagina.Itens.Select(l => l.Id).ToList();
        var tamanhos = (await db.Tamanhos.AsNoTracking()
                .Where(t => ids.Contains(t.GradeId))
                .OrderBy(t => t.Ordem)
                .Select(t => new { t.GradeId, t.Nome })
                .ToListAsync(ct))
            .ToLookup(t => t.GradeId, t => t.Nome);

        return new PaginaDeResultado<GradeResumoDto>([.. pagina.Itens.Select(l => new GradeResumoDto(l.Id, l.Nome, [.. tamanhos[l.Id]], l.Ativo))], pagina.Total);
    }

    public async Task<ResultadoDeGrade> ObterAsync(Guid id, CancellationToken ct)
    {
        var grade = await db.Grades.AsNoTracking().Include(g => g.Tamanhos).SingleOrDefaultAsync(g => g.Id == id, ct);
        return grade is null ? ResultadoDeGrade.Erro(FalhaDeGrade.NaoEncontrada) : ResultadoDeGrade.Ok(Mapear(grade));
    }

    public async Task<ResultadoDeGrade> CriarAsync(GradeRequest dados, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(dados);
        var nome = dados.Nome.Trim();

        // Grade nova não tem tamanhos que já existam: mandar um id é pedido inválido.
        if (dados.Tamanhos.Any(t => t.Id is not null))
        {
            return ResultadoDeGrade.Erro(FalhaDeGrade.TamanhoInvalido);
        }

        if (await NomeEmUsoAsync(nome, null, ct))
        {
            return ResultadoDeGrade.Erro(FalhaDeGrade.NomeEmUso);
        }

        var grade = new Grade { Nome = nome };
        for (var i = 0; i < dados.Tamanhos.Count; i++)
        {
            grade.Tamanhos.Add(new Tamanho { Nome = NomeDoTamanho(dados.Tamanhos[i].Nome), Ordem = i });
        }

        db.Grades.Add(grade);
        return await SalvarAsync(grade, ct);
    }

    public async Task<ResultadoDeGrade> AtualizarAsync(Guid id, GradeRequest dados, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(dados);
        var grade = await db.Grades.Include(g => g.Tamanhos).SingleOrDefaultAsync(g => g.Id == id, ct);
        if (grade is null)
        {
            return ResultadoDeGrade.Erro(FalhaDeGrade.NaoEncontrada);
        }

        var nome = dados.Nome.Trim();
        var existentes = grade.Tamanhos.ToDictionary(t => t.Id);
        var enviados = dados.Tamanhos.Where(t => t.Id is not null).Select(t => t.Id!.Value).ToList();

        // Só vale mandar tamanhos que são desta grade, e cada um uma vez.
        if (enviados.Any(i => !existentes.ContainsKey(i)) || enviados.Distinct().Count() != enviados.Count)
        {
            return ResultadoDeGrade.Erro(FalhaDeGrade.TamanhoInvalido);
        }

        if (await NomeEmUsoAsync(nome, id, ct))
        {
            return ResultadoDeGrade.Erro(FalhaDeGrade.NomeEmUso);
        }

        grade.Nome = nome;

        // Tamanho que não veio na lista é removido, e com ele os SKUs dele.
        var removidos = grade.Tamanhos.Where(t => !enviados.Contains(t.Id)).ToList();
        var idsRemovidos = removidos.Select(t => t.Id).ToList();
        var skusRemovidos = await db.Skus.Where(s => idsRemovidos.Contains(s.TamanhoId)).ToListAsync(ct);
        var idsDosSkus = skusRemovidos.Select(s => s.Id).ToList();

        // Tamanho que já se moveu não sai: o histórico de estoque dele ficaria sem dono. Sem movimentação, o SKU vai junto.
        if (await db.Movimentacoes.AnyAsync(m => idsDosSkus.Contains(m.SkuId), ct))
        {
            return ResultadoDeGrade.Erro(FalhaDeGrade.TamanhoComMovimentacao);
        }

        db.Skus.RemoveRange(skusRemovidos);
        db.Tamanhos.RemoveRange(removidos);

        // Tamanho novo gera um SKU em cada produto que usa esta grade.
        var produtosDaGrade = await db.Produtos.Where(p => p.GradeId == id).Select(p => p.Id).ToListAsync(ct);

        for (var i = 0; i < dados.Tamanhos.Count; i++)
        {
            var pedido = dados.Tamanhos[i];
            if (pedido.Id is { } tamanhoId)
            {
                var tamanho = existentes[tamanhoId];
                tamanho.Nome = NomeDoTamanho(pedido.Nome);
                tamanho.Ordem = i;
            }
            else
            {
                // Pelo DbSet, não pela coleção da grade: o tamanho já nasce com Id, e entrando pela coleção de uma grade rastreada
                // o EF o trataria como existente (Modified) em vez de novo (Added).
                var novo = new Tamanho { GradeId = grade.Id, Nome = NomeDoTamanho(pedido.Nome), Ordem = i };
                db.Tamanhos.Add(novo);
                db.Skus.AddRange(produtosDaGrade.Select(produtoId => new Sku { ProdutoId = produtoId, TamanhoId = novo.Id }));
            }
        }

        // Mudar só os tamanhos deixa a linha da grade intacta; marcar força o UPDATE, e com ele a conferência da versão.
        var entrada = db.Entry(grade);
        entrada.Property(g => g.AtualizadoEm).IsModified = true;
        entrada.Property(g => g.Version).OriginalValue = dados.Versao!.Value;
        return await SalvarAsync(grade, ct);
    }

    public async Task<ResultadoDeGrade> AlterarSituacaoAsync(Guid id, bool ativo, CancellationToken ct)
    {
        var grade = await db.Grades.Include(g => g.Tamanhos).SingleOrDefaultAsync(g => g.Id == id, ct);
        if (grade is null)
        {
            return ResultadoDeGrade.Erro(FalhaDeGrade.NaoEncontrada);
        }

        grade.Ativo = ativo;
        await db.SaveChangesAsync(ct);
        return ResultadoDeGrade.Ok(Mapear(grade));
    }

    private async Task<ResultadoDeGrade> SalvarAsync(Grade grade, CancellationToken ct)
    {
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation } erro)
        {
            // O índice único decide: duas gravações simultâneas com o mesmo nome de grade, ou tamanhos que ficam com o mesmo nome
            // durante a gravação (trocar os nomes de dois tamanhos entre si na mesma edição cai aqui).
            return ResultadoDeGrade.Erro(erro.ConstraintName == IndiceDoNomeDoTamanho ? FalhaDeGrade.TamanhosRepetidos : FalhaDeGrade.NomeEmUso);
        }

        return ResultadoDeGrade.Ok(Mapear(grade));
    }

    private Task<bool> NomeEmUsoAsync(string nome, Guid? ignorarId, CancellationToken ct)
    {
        var minusculo = nome.ToLowerInvariant();

        // Tem de virar lower(nome) no SQL, igual ao índice único da migration; string.Equals não garante essa tradução.
#pragma warning disable CA1862
        return db.Grades.AnyAsync(g => g.Nome.ToLower() == minusculo && g.Id != ignorarId, ct);
#pragma warning restore CA1862
    }

    /// <summary>Tamanho se grava sem espaços nas pontas e em maiúsculas ("p" vira "P", "gg" vira "GG"); número e símbolo não mudam.</summary>
    private static string NomeDoTamanho(string nome) => nome.Trim().ToUpperInvariant();

    private static GradeDto Mapear(Grade g) =>
        new(g.Id, g.Nome, [.. g.Tamanhos.OrderBy(t => t.Ordem).Select(t => new TamanhoDto(t.Id, t.Nome))], g.Ativo, g.Version);

    internal sealed record LinhaDeGrade(Guid Id, string Nome, bool Ativo);
}
