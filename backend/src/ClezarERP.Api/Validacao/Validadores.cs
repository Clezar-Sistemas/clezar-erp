using ClezarERP.Api.Controllers;
using ClezarERP.Application.Listagem;
using FluentValidation;

namespace ClezarERP.Api.Validacao;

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
        RuleFor(x => x.Ordenar).Matches("^[A-Za-z][A-Za-z0-9_]*(:(asc|desc))?$")
            .When(x => !string.IsNullOrEmpty(x.Ordenar))
            .WithMessage("Use o formato coluna ou coluna:asc|desc.");
        RuleFor(x => x.Filtro).Must(f => f is null || f.Length <= ParametrosDeListagem.MaximoDeFiltros)
            .WithMessage($"No máximo {ParametrosDeListagem.MaximoDeFiltros} filtros por pedido.");
        RuleForEach(x => x.Filtro).Matches("^[A-Za-z][A-Za-z0-9_]*:.{1,100}$")
            .WithMessage("Cada filtro deve ter o formato coluna:valor (valor de até 100 caracteres).");
    }
}
