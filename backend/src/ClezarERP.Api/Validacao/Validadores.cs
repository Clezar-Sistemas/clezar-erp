using ClezarERP.Api.Controllers;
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
