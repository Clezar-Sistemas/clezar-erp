using ClezarERP.Application.Estoque.Categorias;
using ClezarERP.Application.Estoque.Colecoes;
using ClezarERP.Application.Estoque.Composicoes;
using ClezarERP.Application.Estoque.Marcas;
using ClezarERP.Application.Estoque.Selos;
using ClezarERP.Infra.Data;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Estoque.Importacao;

/// <summary>Um cadastro que a planilha cita pelo nome: como ler o que existe e, se puder nascer pela importação, como criar.</summary>
public sealed record FonteDeCadastro(
    string Chave,
    string Nome,
    bool Feminino,
    Func<CancellationToken, Task<List<RegistroDaFonte>>> Carregar,
    Func<string, Guid?, CancellationToken, Task<Guid?>>? Criar,
    bool EmArvore = false);

/// <summary><c>Pai</c> só vale num cadastro em árvore.</summary>
public sealed record RegistroDaFonte(Guid Id, string Nome, bool Ativo, Guid? Pai = null);

/// <summary>Os cadastros que <c>Cadastro = "..."</c> das anotações pode citar. Cadastro novo na planilha é uma linha aqui.</summary>
public sealed class FontesDeCadastro(
    ClezarDbContext db,
    IMarcaService marcas,
    ICategoriaService categorias,
    IColecaoService colecoes,
    IComposicaoService composicoes,
    ISeloService selos)
{
    public IReadOnlyList<FonteDeCadastro> Todas =>
    [
        new("marca", "marca", true,
            ct => db.Marcas.AsNoTracking().Select(x => new RegistroDaFonte(x.Id, x.Nome, x.Ativo)).ToListAsync(ct),
            async (nome, _, ct) => (await marcas.CriarAsync(new MarcaRequest(nome, null), ct)).Valor?.Id),
        new("categoria", "categoria", true,
            ct => db.Categorias.AsNoTracking().Select(x => new RegistroDaFonte(x.Id, x.Nome, x.Ativo, x.ParentId)).ToListAsync(ct),
            async (nome, pai, ct) => (await categorias.CriarAsync(new CategoriaRequest(nome, pai, null), ct)).Valor?.Id,
            EmArvore: true),
        new("colecao", "coleção", true,
            ct => db.Colecoes.AsNoTracking().Select(x => new RegistroDaFonte(x.Id, x.Nome, x.Ativo)).ToListAsync(ct),
            async (nome, _, ct) => (await colecoes.CriarAsync(new ColecaoRequest(nome, null), ct)).Valor?.Id),
        new("composicao", "composição", true,
            ct => db.Composicoes.AsNoTracking().Select(x => new RegistroDaFonte(x.Id, x.Nome, x.Ativo)).ToListAsync(ct),
            async (nome, _, ct) => (await composicoes.CriarAsync(new ComposicaoRequest(nome, null), ct)).Valor?.Id),
        new("selo", "selo", false,
            ct => db.Selos.AsNoTracking().Select(x => new RegistroDaFonte(x.Id, x.Nome, x.Ativo)).ToListAsync(ct),
            async (nome, _, ct) => (await selos.CriarAsync(new SeloRequest(nome, null), ct)).Valor?.Id),
        new("grade", "grade", true,
            ct => db.Grades.AsNoTracking().Select(x => new RegistroDaFonte(x.Id, x.Nome, x.Ativo)).ToListAsync(ct),
            null),
    ];
}
