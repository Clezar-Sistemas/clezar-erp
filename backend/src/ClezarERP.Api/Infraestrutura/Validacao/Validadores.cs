using ClezarERP.Api.Controllers;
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

internal sealed class ClienteRequestValidator : AbstractValidator<ClienteRequest>
{
    private static readonly HashSet<string> Ufs =
    [
        "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
    ];

    public ClienteRequestValidator()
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

internal sealed class RevendedorRequestValidator : AbstractValidator<RevendedorRequest>
{
    private static readonly HashSet<string> Ufs =
    [
        "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
    ];

    public RevendedorRequestValidator()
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

internal sealed class FornecedorRequestValidator : AbstractValidator<FornecedorRequest>
{
    private static readonly HashSet<string> Ufs =
    [
        "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
    ];

    public FornecedorRequestValidator()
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
