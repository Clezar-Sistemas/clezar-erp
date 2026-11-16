using ClezarERP.Domain.Entities.Estoque;
using ClezarERP.Domain.Comum;

namespace ClezarERP.Tests.Estoque;

public sealed class ArvoreDeCategoriasTests
{
    private static readonly Categoria Feminino = Nova("Feminino");
    private static readonly Categoria Infantil = Nova("Infantil");
    private static readonly Categoria Adulto = Nova("Adulto", Feminino);
    private static readonly Categoria Curto = Nova("Curto", Adulto);
    private static readonly Categoria Longo = Nova("Longo", Adulto);

    private static Categoria Nova(string nome, Categoria? pai = null) => new() { Nome = nome, ParentId = pai?.Id };

    // Fora de ordem de propósito: a árvore não pode depender da ordem em que as linhas chegam.
    private static ArvoreDeCategorias<Categoria> Arvore() => new([Longo, Infantil, Curto, Feminino, Adulto]);

    [Fact]
    public void Caminho_e_nivel_seguem_da_raiz_ate_a_categoria()
    {
        var arvore = Arvore();

        Assert.Equal("Feminino", arvore.Caminho(Feminino.Id));
        Assert.Equal("Feminino › Adulto › Curto", arvore.Caminho(Curto.Id));
        Assert.Equal(1, arvore.Nivel(Feminino.Id));
        Assert.Equal(3, arvore.Nivel(Curto.Id));
    }

    [Fact]
    public void Altura_conta_a_propria_categoria_e_tudo_abaixo()
    {
        var arvore = Arvore();

        Assert.Equal(1, arvore.Altura(Curto.Id));
        Assert.Equal(2, arvore.Altura(Adulto.Id));
        Assert.Equal(3, arvore.Altura(Feminino.Id));
    }

    [Fact]
    public void Subarvore_inclui_a_propria_categoria_e_as_descendentes_mas_nao_as_irmas()
    {
        var arvore = Arvore();

        Assert.True(arvore.EhDaSubarvore(Feminino.Id, Feminino.Id));
        Assert.True(arvore.EhDaSubarvore(Feminino.Id, Curto.Id));
        Assert.False(arvore.EhDaSubarvore(Adulto.Id, Feminino.Id));
        Assert.False(arvore.EhDaSubarvore(Feminino.Id, Infantil.Id));
    }

    [Fact]
    public void Ordem_de_arvore_poe_cada_categoria_antes_das_filhas_e_as_irmas_em_ordem_alfabetica()
    {
        var nomes = Arvore().EmOrdemDeArvore().Select(c => c.Nome);

        Assert.Equal(["Feminino", "Adulto", "Curto", "Longo", "Infantil"], nomes);
    }

    [Fact]
    public void Filhas_de_null_sao_as_raizes()
    {
        Assert.Equal(["Feminino", "Infantil"], Arvore().Filhas(null).Select(c => c.Nome));
    }

    [Fact]
    public void Filhas_ativas_so_contam_as_ativas()
    {
        Curto.Ativo = false;
        Longo.Ativo = false;
        try
        {
            Assert.False(Arvore().TemFilhasAtivas(Adulto.Id));
            Assert.True(Arvore().TemFilhasAtivas(Feminino.Id));
        }
        finally
        {
            Curto.Ativo = true;
            Longo.Ativo = true;
        }
    }

    [Fact]
    public void No_contexto_junta_as_achadas_as_de_cima_e_tudo_que_esta_abaixo()
    {
        var arvore = Arvore();

        Assert.Equal(new HashSet<Guid> { Feminino.Id, Adulto.Id, Curto.Id, Longo.Id }, arvore.NoContexto([Adulto.Id]));
        Assert.Equal(new HashSet<Guid> { Feminino.Id, Adulto.Id, Curto.Id }, arvore.NoContexto([Curto.Id]));
        Assert.Equal(new HashSet<Guid> { Infantil.Id }, arvore.NoContexto([Infantil.Id]));
        Assert.Empty(arvore.NoContexto([]));
    }

    [Fact]
    public void No_contexto_so_leva_para_baixo_o_que_a_regra_aceita_e_o_que_esta_abaixo_do_recusado_vai_junto()
    {
        var arvore = Arvore();

        Assert.Equal(new HashSet<Guid> { Feminino.Id, Adulto.Id, Curto.Id }, arvore.NoContexto([Adulto.Id], c => c.Id != Longo.Id));
        // Recusar o Adulto tira também Curto e Longo, que estão abaixo dele.
        Assert.Equal(new HashSet<Guid> { Feminino.Id }, arvore.NoContexto([Feminino.Id], c => c.Id != Adulto.Id));
    }

    [Fact]
    public void Dados_com_ciclo_sao_recusados_em_vez_de_travar()
    {
        var a = Nova("A");
        var b = Nova("B", a);
        a.ParentId = b.Id;

        Assert.Throws<InvalidOperationException>(() => new ArvoreDeCategorias<Categoria>([a, b]).Nivel(a.Id));
    }
}
