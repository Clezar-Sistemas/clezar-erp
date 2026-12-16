using ClezarERP.Api.Controllers;
using ClezarERP.Api.Controllers.Administracao;
using ClezarERP.Application.Comum.Cadastros;
using ClezarERP.Application.Comum.Categorias;
using ClezarERP.Application.Estoque.Categorias;
using ClezarERP.Application.Estoque.Colecoes;
using ClezarERP.Application.Estoque.Composicoes;
using ClezarERP.Application.Estoque.Grades;
using ClezarERP.Application.Estoque.Imagens;
using ClezarERP.Application.Estoque.Movimentacoes;
using ClezarERP.Domain.Entities.Estoque;
using ClezarERP.Application.Estoque.Produtos;
using ClezarERP.Application.Estoque.Marcas;
using ClezarERP.Application.Financeiro.CategoriasFinanceiras;
using ClezarERP.Application.Financeiro.ContasBancarias;
using ClezarERP.Application.Financeiro.ContasRecorrentes;
using ClezarERP.Application.Compras.CondicoesDePagamento;
using ClezarERP.Application.Financeiro.Meios;
using ClezarERP.Domain.Entities.Financeiro;
using ClezarERP.Application.Pessoas;
using ClezarERP.Application.Pessoas.Clientes;
using ClezarERP.Application.Pessoas.Fornecedores;
using ClezarERP.Application.Pessoas.Revendedores;
using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Domain.Documentos;
using ClezarERP.Domain.Entities.Identidade;
using FluentValidation;

namespace ClezarERP.Api.Infraestrutura.Validacao;

internal sealed class LoginRequestValidator : AbstractValidator<LoginRequest>
{
    public LoginRequestValidator()
    {
        RuleFor(x => x.Login).NotEmpty().MaximumLength(100);
        RuleFor(x => x.Senha).NotEmpty().MaximumLength(200);
    }
}

internal sealed class RefreshRequestValidator : AbstractValidator<RefreshRequest>
{
    public RefreshRequestValidator() => RuleFor(x => x.RefreshToken).NotEmpty().MaximumLength(200);
}

internal sealed class TrocarSenhaRequestValidator : AbstractValidator<TrocarSenhaRequest>
{
    public TrocarSenhaRequestValidator()
    {
        RuleFor(x => x.SenhaAtual).NotEmpty().MaximumLength(200);
        RuleFor(x => x.NovaSenha).NotEmpty().MaximumLength(200);
    }
}

internal sealed class TrocarEmpresaRequestValidator : AbstractValidator<TrocarEmpresaRequest>
{
    public TrocarEmpresaRequestValidator() => RuleFor(x => x.EmpresaId).NotEmpty();
}

internal sealed class EmpresaRequestValidator : AbstractValidator<EmpresaRequest>
{
    public EmpresaRequestValidator()
    {
        RuleFor(x => x.Nome).NotEmpty().Length(2, 200);
        RuleFor(x => x.Cor).Matches("^#[0-9a-fA-F]{6}$").When(x => !string.IsNullOrEmpty(x.Cor)).WithMessage("Cor inválida: use o formato #rrggbb.");
        RuleFor(x => x.Whatsapp).Must(w => w!.Count(char.IsAsciiDigit) is >= 10 and <= 13 && w!.All(c => char.IsAsciiDigit(c) || " ()+-".Contains(c)))
            .When(x => !string.IsNullOrWhiteSpace(x.Whatsapp)).WithMessage("Informe o WhatsApp com DDD.");
        RuleFor(x => x.Instagram).Matches("^\\s*@?[A-Za-z0-9._]{1,30}\\s*$").When(x => !string.IsNullOrWhiteSpace(x.Instagram)).WithMessage("Informe só o usuário do Instagram.");
        RuleFor(x => x.Endereco).MaximumLength(200).WithMessage("Máximo de 200 caracteres.");
    }
}

internal sealed class CriarUsuarioRequestValidator : AbstractValidator<CriarUsuarioRequest>
{
    public CriarUsuarioRequestValidator()
    {
        RuleFor(x => x.Nome).NotEmpty().Length(2, 200);
        RuleFor(x => x.Login).NotEmpty().Length(3, 100)
            .Matches("^[A-Za-z0-9._-]+$").WithMessage("O login só pode ter letras, números, ponto, hífen e sublinhado.");
        RuleFor(x => x.SenhaTemporaria).NotEmpty().MaximumLength(200);
        RuleFor(x => x.EmpresaIds).NotNull();
    }
}

internal sealed class AtualizarUsuarioRequestValidator : AbstractValidator<AtualizarUsuarioRequest>
{
    public AtualizarUsuarioRequestValidator()
    {
        RuleFor(x => x.Nome).NotEmpty().Length(2, 200);
        RuleFor(x => x.EmpresaIds).NotNull();
    }
}

internal sealed class RedefinirSenhaRequestValidator : AbstractValidator<RedefinirSenhaRequest>
{
    public RedefinirSenhaRequestValidator() => RuleFor(x => x.SenhaTemporaria).NotEmpty().MaximumLength(200);
}

internal sealed class ListagemQueryValidator : AbstractValidator<ListagemQuery>
{
    public ListagemQueryValidator()
    {
        RuleFor(x => x.Busca).MaximumLength(100);
        RuleFor(x => x.Pagina).InclusiveBetween(1, 100_000);
        RuleFor(x => x.Tamanho).InclusiveBetween(1, ParametrosDeListagem.TamanhoMaximo)
            .WithMessage($"O tamanho da página deve ficar entre 1 e {ParametrosDeListagem.TamanhoMaximo}.");
        RuleFor(x => x.Ordenar).Matches("^[A-Za-z][A-Za-z0-9_]*(:(asc|desc))?(,[A-Za-z][A-Za-z0-9_]*(:(asc|desc))?){0,3}$")
            .When(x => !string.IsNullOrEmpty(x.Ordenar))
            .WithMessage("Use o formato coluna ou coluna:asc|desc, com até 4 colunas separadas por vírgula.");
        RuleFor(x => x.Filtro).Must(f => f is null || f.Length <= ParametrosDeListagem.MaximoDeFiltros)
            .WithMessage($"No máximo {ParametrosDeListagem.MaximoDeFiltros} filtros por pedido.");
        RuleForEach(x => x.Filtro).Matches("^[A-Za-z][A-Za-z0-9_]*:.{1,100}$")
            .WithMessage("Cada filtro deve ter o formato coluna:valor (valor de até 100 caracteres).");
    }
}

/// <summary>Regras de dados de toda pessoa (cliente, revendedor, fornecedor). Cada cadastro só herda, sem acrescentar nada.</summary>
internal abstract class PessoaRequestValidator<TRequest> : AbstractValidator<TRequest>
    where TRequest : IPessoaRequest
{
    private static readonly HashSet<string> Ufs =
    [
        "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
    ];

    protected PessoaRequestValidator()
    {
        RuleFor(x => x.Nome).NotEmpty().WithMessage("Informe o nome.").Length(2, 200);
        RuleFor(x => x.Documento).Must(Documentos.CpfOuCnpjValido)
            .When(x => !string.IsNullOrWhiteSpace(x.Documento))
            .WithMessage("CPF ou CNPJ inválido.");
        RuleFor(x => x.Telefone).Must(Documentos.TelefoneValido)
            .When(x => !string.IsNullOrWhiteSpace(x.Telefone))
            .WithMessage("Telefone inválido. Informe o DDD e o número.");
        RuleFor(x => x.Email).EmailAddress().WithMessage("E-mail inválido.")
            .When(x => !string.IsNullOrWhiteSpace(x.Email));
        RuleFor(x => x.Email).MaximumLength(200);
        RuleFor(x => x.Cep).Must(Documentos.CepValido)
            .When(x => !string.IsNullOrWhiteSpace(x.Cep))
            .WithMessage("CEP inválido.");
        RuleFor(x => x.Uf).Must(uf => Ufs.Contains(uf!.Trim().ToUpperInvariant()))
            .When(x => !string.IsNullOrWhiteSpace(x.Uf))
            .WithMessage("UF inválida.");
        RuleFor(x => x.Logradouro).MaximumLength(200);
        RuleFor(x => x.Numero).MaximumLength(20);
        RuleFor(x => x.Complemento).MaximumLength(100);
        RuleFor(x => x.Bairro).MaximumLength(100);
        RuleFor(x => x.Cidade).MaximumLength(100);
        RuleFor(x => x.Observacao).MaximumLength(1000);
        RuleFor(x => x.Latitude).InclusiveBetween(-90, 90).When(x => x.Latitude is not null).WithMessage("Latitude deve ficar entre -90 e 90.");
        RuleFor(x => x.Longitude).InclusiveBetween(-180, 180).When(x => x.Longitude is not null).WithMessage("Longitude deve ficar entre -180 e 180.");
        RuleFor(x => x.Longitude).NotNull().When(x => x.Latitude is not null).WithMessage("Informe a longitude junto com a latitude.");
        RuleFor(x => x.Latitude).NotNull().When(x => x.Longitude is not null).WithMessage("Informe a latitude junto com a longitude.");
    }
}

/// <summary>Regras de dados de todo cadastro com nome (marca, coleção). Cada cadastro só herda, sem acrescentar nada.</summary>
internal abstract class CadastroComNomeRequestValidator<TRequest> : AbstractValidator<TRequest>
    where TRequest : ICadastroComNomeRequest
{
    protected CadastroComNomeRequestValidator() =>
        RuleFor(x => x.Nome).NotEmpty().WithMessage("Informe o nome.").Length(2, 100);
}

/// <summary>Regras de dados de toda categoria em árvore (de produto, financeira...). Cada categoria só herda e acrescenta o que é dela.</summary>
internal abstract class CategoriaEmArvoreRequestValidator<TRequest> : AbstractValidator<TRequest>
    where TRequest : ICategoriaEmArvoreRequest
{
    protected CategoriaEmArvoreRequestValidator() =>
        RuleFor(x => x.Nome).NotEmpty().WithMessage("Informe o nome.").Length(2, 100);
}

internal sealed class CategoriaRequestValidator : CategoriaEmArvoreRequestValidator<CategoriaRequest>;

internal sealed class GradeRequestValidator : AbstractValidator<GradeRequest>
{
    public const int MaximoDeTamanhos = 30;

    public GradeRequestValidator()
    {
        RuleFor(x => x.Nome).NotEmpty().WithMessage("Informe o nome.").Length(2, 100);
        RuleFor(x => x.Tamanhos).NotNull().Must(t => t is { Count: >= 1 and <= MaximoDeTamanhos })
            .WithMessage($"Informe de 1 a {MaximoDeTamanhos} tamanhos.");
        RuleFor(x => x.Tamanhos)
            .Must(t => t.Where(x => x is not null).Select(x => (x.Nome ?? "").Trim().ToUpperInvariant()).Distinct().Count() == t.Count)
            .When(x => x.Tamanhos is not null)
            .WithMessage("Há tamanhos repetidos na grade.");
        RuleForEach(x => x.Tamanhos).NotNull().ChildRules(t => t.RuleFor(x => x.Nome)
            .NotEmpty().WithMessage("Informe o tamanho.")
            .MaximumLength(20).WithMessage("Máximo de 20 caracteres."));
    }
}

internal sealed class EdicaoEmLoteRequestValidator : AbstractValidator<EdicaoEmLoteRequest>
{
    private const decimal ValorMaximo = 9_999_999_999.99m;

    public EdicaoEmLoteRequestValidator()
    {
        RuleFor(x => x.ProdutoIds).NotEmpty().WithMessage("Escolha ao menos um produto.").Must(i => i is null || i.Count <= 500).WithMessage("No máximo 500 produtos por vez.");
        RuleFor(x => x.PrecoVarejo).Must(Vale).WithMessage("Informe um valor de zero em diante, ou um percentual de -99 a 1000.");
        RuleFor(x => x.PrecoAtacado).Must(Vale).WithMessage("Informe um valor de zero em diante, ou um percentual de -99 a 1000.");
        RuleFor(x => x)
            .Must(x => x.PrecoVarejo is not null || x.PrecoAtacado is not null || x.CategoriaId is not null || x.SelosAAdicionar?.Count > 0 || x.SelosARemover?.Count > 0 || x.Ativo is not null)
            .WithName("alteracoes").WithMessage("Informe o que mudar.");
    }

    private static bool Vale(AjusteDePreco? a) => a is null
        || (a.Tipo == TipoDeAjusteDePreco.ValorNovo ? a.Valor is >= 0 and <= ValorMaximo : a.Tipo == TipoDeAjusteDePreco.Percentual && a.Valor is >= -99 and <= 1000);
}

internal sealed class ProdutoRequestValidator : AbstractValidator<ProdutoRequest>
{
    private const decimal ValorMaximo = 9_999_999_999.99m;

    public ProdutoRequestValidator()
    {
        // Vazia é permitida: o servidor gera REF-00001, REF-00002... (ver ProdutoService).
        RuleFor(x => x.Referencia).MaximumLength(30).WithMessage("Máximo de 30 caracteres.");
        RuleFor(x => x.Nome).NotEmpty().WithMessage("Informe o nome.").Length(2, 150).WithMessage("O nome tem de 2 a 150 caracteres.");
        RuleFor(x => x.MarcaId).NotEmpty().WithMessage("Informe a marca.");
        RuleFor(x => x.GradeId).NotEmpty().WithMessage("Informe a grade.");
        RuleFor(x => x.PrecoVarejo).InclusiveBetween(0, ValorMaximo).WithMessage("Informe um valor de zero em diante.");
        RuleFor(x => x.PrecoAtacado).InclusiveBetween(0, ValorMaximo).WithMessage("Informe um valor de zero em diante.");
        RuleFor(x => x.Custo).InclusiveBetween(0, ValorMaximo).When(x => x.Custo is not null).WithMessage("Informe um valor de zero em diante.");
        RuleFor(x => x.SeloIds).Must(s => s!.Count <= 10).When(x => x.SeloIds is not null).WithMessage("Escolha no máximo 10 selos.");
        RuleFor(x => x.EstoqueInicial).Must(e => e!.Count <= 60).When(x => x.EstoqueInicial is not null).WithMessage("Informe no máximo 60 tamanhos.");
        RuleFor(x => x.PrecosDosTamanhos).Must(e => e!.Count <= 60).When(x => x.PrecosDosTamanhos is not null).WithMessage("Informe no máximo 60 tamanhos.");
        RuleForEach(x => x.PrecosDosTamanhos).NotNull().ChildRules(e =>
        {
            e.RuleFor(x => x.Tamanho).NotEmpty().WithMessage("Informe o tamanho.");
            e.RuleFor(x => x.PrecoVarejo).InclusiveBetween(0, ValorMaximo).When(x => x.PrecoVarejo is not null).WithMessage("Informe um valor de zero em diante.");
            e.RuleFor(x => x.PrecoAtacado).InclusiveBetween(0, ValorMaximo).When(x => x.PrecoAtacado is not null).WithMessage("Informe um valor de zero em diante.");
        });
        RuleForEach(x => x.EstoqueInicial).NotNull().ChildRules(e =>
        {
            e.RuleFor(x => x.Tamanho).NotEmpty().WithMessage("Informe o tamanho.");
            e.RuleFor(x => x.Quantidade).InclusiveBetween(0, MovimentarRequestValidator.QuantidadeMaxima).WithMessage("Informe uma quantidade de zero em diante.");
        });
    }
}

internal sealed class ImagemRequestValidator : AbstractValidator<ImagemRequest>
{
    public ImagemRequestValidator() => RuleFor(x => x.DadosBase64).NotEmpty().WithMessage("Envie a foto.");
}

internal sealed class MovimentarRequestValidator : AbstractValidator<MovimentarRequest>
{
    public const int QuantidadeMaxima = 1_000_000;

    public MovimentarRequestValidator()
    {
        RuleFor(x => x.ProdutoId).NotEmpty().WithMessage("Informe o produto.");
        RuleFor(x => x.Tipo).Must(t => t is TipoDeMovimentacao.Entrada or TipoDeMovimentacao.Saida or TipoDeMovimentacao.Ajuste)
            .WithMessage("Escolha entrada, saída ou ajuste.");
        RuleFor(x => x.Observacao).MaximumLength(200).WithMessage("Máximo de 200 caracteres.");
        RuleFor(x => x.Observacao).NotEmpty().When(x => x.Tipo == TipoDeMovimentacao.Ajuste).WithMessage("Explique o motivo do ajuste.");
        RuleFor(x => x.Itens).NotNull().Must(i => i is { Count: >= 1 and <= 60 }).WithMessage("Informe de 1 a 60 tamanhos.");
        RuleFor(x => x.Itens).Must(i => i.Where(x => x is not null).Select(x => x.SkuId).Distinct().Count() == i.Count)
            .When(x => x.Itens is not null).WithMessage("Há tamanho repetido.");
        RuleForEach(x => x.Itens).NotNull().ChildRules(i => i.RuleFor(x => x.Quantidade)
            .InclusiveBetween(-QuantidadeMaxima, QuantidadeMaxima).NotEqual(0).WithMessage("Informe uma quantidade diferente de zero."));
        RuleFor(x => x.Itens).Must(i => i.All(x => x.Quantidade > 0))
            .When(x => x.Itens is not null && x.Tipo is TipoDeMovimentacao.Entrada or TipoDeMovimentacao.Saida)
            .WithMessage("Em entrada e saída a quantidade é positiva.");
    }
}

internal sealed class MarcaRequestValidator : CadastroComNomeRequestValidator<MarcaRequest>;

internal sealed class OperadoraRequestValidator : CadastroComNomeRequestValidator<ClezarERP.Application.Financeiro.Operadoras.OperadoraRequest>;

internal sealed class ColecaoRequestValidator : CadastroComNomeRequestValidator<ColecaoRequest>;

internal sealed class ComposicaoRequestValidator : CadastroComNomeRequestValidator<ComposicaoRequest>;

internal sealed class ModeloDeCatalogoRequestValidator : CadastroComNomeRequestValidator<ClezarERP.Application.Catalogo.ModeloDeCatalogoRequest>
{
    // Cabem o desenho e até três fontes da empresa, que vão dentro dele.
    private const int TamanhoMaximo = 3 * 1024 * 1024;

    public ModeloDeCatalogoRequestValidator() => RuleFor(x => x.Documento)
        .Must(d => d.ValueKind == System.Text.Json.JsonValueKind.Object && d.GetRawText().Length <= TamanhoMaximo)
        .WithMessage("O desenho do modelo é inválido ou grande demais.");
}

internal sealed class EspelhoDeImpressaoRequestValidator : CadastroComNomeRequestValidator<ClezarERP.Application.Impressao.EspelhoDeImpressaoRequest>
{
    private const int TamanhoMaximo = 8000;

    private static readonly string[] Tipos = ["venda", "encomenda", "ficha", "relatorio"];

    public EspelhoDeImpressaoRequestValidator()
    {
        RuleFor(x => x.Tipo).Must(t => Tipos.Contains(t)).WithMessage("Tipo de impressão desconhecido.");
        RuleFor(x => x.Configuracao).Must(EhObjetoJson).WithMessage("A configuração do espelho é inválida ou grande demais.");
    }

    private static bool EhObjetoJson(string? texto)
    {
        if (texto is null || texto.Length > TamanhoMaximo)
        {
            return false;
        }

        try
        {
            using var json = System.Text.Json.JsonDocument.Parse(texto);
            return json.RootElement.ValueKind == System.Text.Json.JsonValueKind.Object;
        }
        catch (System.Text.Json.JsonException)
        {
            return false;
        }
    }
}

internal sealed class SelecaoDoCatalogoRequestValidator : AbstractValidator<ClezarERP.Application.Catalogo.SelecaoDoCatalogoRequest>
{
    public SelecaoDoCatalogoRequestValidator()
    {
        RuleFor(x => x.CategoriaIds).Must(i => i!.Count <= 500).When(x => x.CategoriaIds is not null).WithMessage("Categorias demais.");
        RuleFor(x => x.ColecaoIds).Must(i => i!.Count <= 500).When(x => x.ColecaoIds is not null).WithMessage("Coleções demais.");
        RuleFor(x => x.ProdutoIds).Must(i => i!.Count <= 2000).When(x => x.ProdutoIds is not null).WithMessage("Escolha no máximo 2000 produtos.");
    }
}

internal sealed class SeloRequestValidator : CadastroComNomeRequestValidator<ClezarERP.Application.Estoque.Selos.SeloRequest>;

internal sealed class ClienteRequestValidator : PessoaRequestValidator<ClienteRequest>;

internal sealed class RevendedorRequestValidator : PessoaRequestValidator<RevendedorRequest>
{
    public RevendedorRequestValidator() =>
        RuleFor(x => x.ComissaoPadrao).Must(c => c is >= 0 and <= 100 && c == decimal.Round(c.GetValueOrDefault(), 2))
            .When(x => x.ComissaoPadrao is not null)
            .WithMessage("A comissão vai de 0 a 100%, com até 2 casas.");
}

internal sealed class FornecedorRequestValidator : PessoaRequestValidator<FornecedorRequest>;

internal sealed class ContaBancariaRequestValidator : CadastroComNomeRequestValidator<ContaBancariaRequest>
{
    public ContaBancariaRequestValidator()
    {
        RuleFor(x => x.Tipo).IsInEnum();
        RuleFor(x => x.BancoId).NotNull().When(x => x.Tipo == TipoDeConta.ContaCorrente).WithMessage("Informe o banco.");
        RuleFor(x => x.Agencia).MaximumLength(10);
        RuleFor(x => x.Numero).MaximumLength(20);
        RuleFor(x => x.SaldoInicial).InclusiveBetween(-999_999_999_999m, 999_999_999_999m).WithMessage("Saldo inicial fora do limite.");
    }
}

internal sealed class ContaRecorrenteRequestValidator : CadastroComNomeRequestValidator<ContaRecorrenteRequest>
{
    public ContaRecorrenteRequestValidator()
    {
        RuleFor(x => x.Valor).GreaterThan(0).WithMessage("Informe o valor.").LessThanOrEqualTo(999_999_999m).WithMessage("Valor fora do limite.");
        RuleFor(x => x.DiaDoVencimento).InclusiveBetween(1, 31).WithMessage("O dia vai de 1 a 31.");
        RuleFor(x => x.CategoriaFinanceiraId).NotEmpty().WithMessage("Escolha a categoria.");
        RuleFor(x => x.Inicio).NotEmpty().WithMessage("Informe o mês em que começa.");
        RuleFor(x => x.Fim!.Value).GreaterThanOrEqualTo(x => x.Inicio).WithMessage("O fim não pode ser antes do início.").When(x => x.Fim is not null);
        RuleFor(x => x.Observacao).MaximumLength(1000);
    }
}

internal sealed class CategoriaFinanceiraRequestValidator : CategoriaEmArvoreRequestValidator<CategoriaFinanceiraRequest>
{
    public CategoriaFinanceiraRequestValidator() => RuleFor(x => x.Natureza).IsInEnum();
}

internal sealed class CondicaoDePagamentoRequestValidator : CadastroComNomeRequestValidator<CondicaoDePagamentoRequest>
{
    public CondicaoDePagamentoRequestValidator()
    {
        RuleFor(x => x.NumeroDeParcelas).InclusiveBetween(1, 60).WithMessage("O número de parcelas vai de 1 a 60.");
        RuleFor(x => x.PrimeiroVencimentoEmDias).InclusiveBetween(0, 365).WithMessage("O primeiro vencimento vai de 0 a 365 dias.");
        RuleFor(x => x.IntervaloEmDias).InclusiveBetween(0, 365).WithMessage("O intervalo vai de 0 a 365 dias.");
        RuleFor(x => x.IntervaloEmDias).GreaterThan(0).When(x => x.NumeroDeParcelas > 1).WithMessage("Informe os dias entre uma parcela e a seguinte.");
    }
}

internal sealed class MeioDePagamentoRequestValidator : CadastroComNomeRequestValidator<MeioDePagamentoRequest>
{
    /// <summary>Quantas taxas cabem: 11 bandeiras × 24 parcelas é o teto teórico; o resto é segurança.</summary>
    private const int MaximoDeTaxas = 300;

    public MeioDePagamentoRequestValidator()
    {
        RuleFor(x => x.Tipo).IsInEnum();
        RuleFor(x => x.QuemPagaATaxa).IsInEnum();
        RuleFor(x => x.Modo).IsInEnum();
        RuleFor(x => x.PrazoEmDiasUteis).InclusiveBetween(0, 365).WithMessage("O prazo vai de 0 a 365 dias úteis.");

        // Só crédito e boleto podem ser parcelados; dinheiro, PIX, débito e os demais são sempre à vista.
        RuleFor(x => x.AceitaParcelas).Equal(false).When(x => Enum.IsDefined(x.Tipo) && !x.Tipo.PodeSerParcelado()).WithMessage("Este tipo de meio é sempre à vista.");

        // Só cartão tem tabela de taxas.
        RuleFor(x => x.Taxas).NotNull().Must(t => t.Count <= MaximoDeTaxas).WithMessage("Tantas taxas não cabem.");
        RuleFor(x => x.Taxas).Empty().When(x => Enum.IsDefined(x.Tipo) && !x.Tipo.TemTabelaDeTaxas()).WithMessage("Só cartão tem tabela de taxas.");
        RuleForEach(x => x.Taxas).SetValidator(new TaxaDeCartaoValidator());

        // Débito é uma parcela só.
        RuleForEach(x => x.Taxas).Must(t => t.Parcelas == 1).When(x => x.Tipo == MetodoDePagamento.CartaoDeDebito).WithMessage("Débito tem 1 parcela.");
        RuleFor(x => x.Taxas)
            .Must(t => t.Select(x => (x.Bandeira, x.Parcelas)).Distinct().Count() == t.Count)
            .When(x => x.Taxas is not null)
            .WithMessage("Há duas taxas para a mesma bandeira e número de parcelas.");
    }
}

internal sealed class TaxaDeCartaoValidator : AbstractValidator<TaxaDeCartaoDto>
{
    public TaxaDeCartaoValidator()
    {
        RuleFor(x => x.Bandeira).IsInEnum();
        RuleFor(x => x.Parcelas).InclusiveBetween(1, 24).WithMessage("O número de parcelas vai de 1 a 24.");
        RuleFor(x => x.TaxaPercentual).InclusiveBetween(0m, 100m).WithMessage("O percentual vai de 0 a 100.");
    }
}

internal sealed class SubstituicaoRequestValidator : AbstractValidator<ClezarERP.Application.Financeiro.Titulos.SubstituicaoRequest>
{
    public SubstituicaoRequestValidator()
    {
        RuleFor(x => x.Data).NotEmpty().WithMessage("Informe a data da substituição.");
        RuleFor(x => x.TitulosIds).NotNull().Must(i => i is { Count: > 0 and <= 200 }).WithMessage("Escolha de 1 a 200 títulos para substituir.");
        RuleFor(x => x.Novos).NotNull().Must(n => n is { Count: > 0 and <= 60 }).WithMessage("Informe de 1 a 60 títulos novos.");
        RuleForEach(x => x.Novos).ChildRules(n =>
        {
            n.RuleFor(v => v.Valor).GreaterThan(0).WithMessage("O valor do título novo precisa ser maior que zero.");
            n.RuleFor(v => v.Vencimento).NotEmpty().WithMessage("Informe o vencimento do título novo.");
            n.RuleFor(v => v.Descricao).MaximumLength(200).WithMessage("A descrição vai até 200 caracteres.");
        });
        RuleFor(x => x.Observacao).MaximumLength(500).WithMessage("A observação vai até 500 caracteres.");
    }
}
