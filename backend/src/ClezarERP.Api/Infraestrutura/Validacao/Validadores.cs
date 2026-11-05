using ClezarERP.Api.Controllers;
using ClezarERP.Application.Comum.Cadastros;
using ClezarERP.Application.Estoque.Categorias;
using ClezarERP.Application.Estoque.Colecoes;
using ClezarERP.Application.Estoque.Composicoes;
using ClezarERP.Application.Estoque.Grades;
using ClezarERP.Application.Estoque.Imagens;
using ClezarERP.Application.Estoque.Movimentacoes;
using ClezarERP.Domain.Entities.Estoque;
using ClezarERP.Application.Estoque.Produtos;
using ClezarERP.Application.Estoque.Marcas;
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
    public EmpresaRequestValidator() => RuleFor(x => x.Nome).NotEmpty().Length(2, 200);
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

internal sealed class CategoriaRequestValidator : AbstractValidator<CategoriaRequest>
{
    public CategoriaRequestValidator() => RuleFor(x => x.Nome).NotEmpty().WithMessage("Informe o nome.").Length(2, 100);
}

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

internal sealed class ProdutoRequestValidator : AbstractValidator<ProdutoRequest>
{
    private const decimal ValorMaximo = 9_999_999_999.99m;

    public ProdutoRequestValidator()
    {
        // Vazia é permitida: o servidor gera REF-00001, REF-00002... (ver ProdutoService).
        RuleFor(x => x.Referencia).MaximumLength(30).WithMessage("Máximo de 30 caracteres.");
        RuleFor(x => x.Nome).NotEmpty().WithMessage("Informe o nome.").Length(2, 150);
        RuleFor(x => x.MarcaId).NotEmpty().WithMessage("Informe a marca.");
        RuleFor(x => x.GradeId).NotEmpty().WithMessage("Informe a grade.");
        RuleFor(x => x.PrecoVarejo).InclusiveBetween(0, ValorMaximo).WithMessage("Informe um valor de zero em diante.");
        RuleFor(x => x.PrecoAtacado).InclusiveBetween(0, ValorMaximo).WithMessage("Informe um valor de zero em diante.");
        RuleFor(x => x.Custo).InclusiveBetween(0, ValorMaximo).When(x => x.Custo is not null).WithMessage("Informe um valor de zero em diante.");
        RuleFor(x => x.EstoqueInicial).Must(e => e!.Count <= 60).When(x => x.EstoqueInicial is not null).WithMessage("Informe no máximo 60 tamanhos.");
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

internal sealed class ColecaoRequestValidator : CadastroComNomeRequestValidator<ColecaoRequest>;

internal sealed class ComposicaoRequestValidator : CadastroComNomeRequestValidator<ComposicaoRequest>;

internal sealed class ClienteRequestValidator : PessoaRequestValidator<ClienteRequest>;

internal sealed class RevendedorRequestValidator : PessoaRequestValidator<RevendedorRequest>;

internal sealed class FornecedorRequestValidator : PessoaRequestValidator<FornecedorRequest>;
