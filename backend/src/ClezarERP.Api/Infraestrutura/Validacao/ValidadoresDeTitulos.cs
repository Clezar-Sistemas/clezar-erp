using ClezarERP.Application.Financeiro.Extrato;
using ClezarERP.Application.Financeiro.Conciliacao;
using ClezarERP.Application.Financeiro.Titulos;
using ClezarERP.Domain.Entities.Financeiro;
using ClezarERP.Domain.Financeiro;
using FluentValidation;

namespace ClezarERP.Api.Infraestrutura.Validacao;

internal static class RegrasDeDinheiro
{
    public const decimal Maximo = 999_999_999m;

    /// <summary>Valor em reais, com no máximo duas casas e dentro do limite.</summary>
    public static IRuleBuilderOptions<T, decimal> Dinheiro<T>(this IRuleBuilder<T, decimal> regra) => regra
        .Must(v => decimal.Round(v, 2) == v).WithMessage("Use no máximo duas casas decimais.")
        .LessThanOrEqualTo(Maximo).WithMessage("Valor acima do limite.");

    public static IRuleBuilderOptions<T, decimal> DinheiroPositivo<T>(this IRuleBuilder<T, decimal> regra) =>
        regra.GreaterThan(0).WithMessage("Informe um valor maior que zero.").Dinheiro();
}

internal sealed class ContaReceberRequestValidator : AbstractValidator<ContaReceberRequest>
{
    public ContaReceberRequestValidator()
    {
        RuleFor(x => x.Descricao).NotEmpty().WithMessage("Informe a descrição.").MaximumLength(200);
        RuleFor(x => x.Valor).DinheiroPositivo();
        RuleFor(x => x.Parcelas).InclusiveBetween(1, Parcelamento.MaximoDeParcelas).WithMessage($"Informe de 1 a {Parcelamento.MaximoDeParcelas} parcelas.");
        RuleFor(x => x.Emissao).NotEmpty().WithMessage("Informe a data.");
        RuleFor(x => x.Bandeira).IsInEnum();
        RuleFor(x => x.Observacao).MaximumLength(1000);
    }
}

internal sealed class ContaPagarRequestValidator : AbstractValidator<ContaPagarRequest>
{
    public ContaPagarRequestValidator()
    {
        RuleFor(x => x.Descricao).NotEmpty().WithMessage("Informe a descrição.").MaximumLength(200);
        RuleFor(x => x.Valor).DinheiroPositivo();
        RuleFor(x => x.Parcelas).InclusiveBetween(1, Parcelamento.MaximoDeParcelas).When(x => x.Parcelas is not null)
            .WithMessage($"Informe de 1 a {Parcelamento.MaximoDeParcelas} parcelas.");
        RuleFor(x => x.Emissao).NotEmpty().WithMessage("Informe a data.");
        RuleFor(x => x.CategoriaFinanceiraId).NotEmpty().WithMessage("Informe a categoria.");
        RuleFor(x => x.Observacao).MaximumLength(1000);
    }
}

internal sealed class BaixaRequestValidator : AbstractValidator<BaixaRequest>
{
    public BaixaRequestValidator()
    {
        RuleFor(x => x.Data).NotEmpty().WithMessage("Informe a data.");
        RuleFor(x => x.Valor).DinheiroPositivo();
        RuleFor(x => x.Juros).GreaterThanOrEqualTo(0).WithMessage("Não pode ser negativo.").Dinheiro();
        RuleFor(x => x.Multa).GreaterThanOrEqualTo(0).WithMessage("Não pode ser negativo.").Dinheiro();
        RuleFor(x => x.Desconto).GreaterThanOrEqualTo(0).WithMessage("Não pode ser negativo.").Dinheiro();
        RuleFor(x => x.Taxa!.Value).GreaterThanOrEqualTo(0).WithMessage("Não pode ser negativa.").Dinheiro().When(x => x.Taxa is not null);
        RuleFor(x => x.ContaBancariaId).NotEmpty().WithMessage("Informe a conta.");
        RuleFor(x => x.Observacao).MaximumLength(500);
    }
}

internal sealed class EstornoRequestValidator : AbstractValidator<EstornoRequest>
{
    public EstornoRequestValidator()
    {
        RuleFor(x => x.Motivo).NotEmpty().WithMessage("Explique o motivo do estorno.").MaximumLength(300);
    }
}

internal sealed class ImportarExtratoRequestValidator : AbstractValidator<ImportarExtratoRequest>
{
    public ImportarExtratoRequestValidator()
    {
        RuleFor(x => x.ContaBancariaId).NotEmpty().WithMessage("Escolha a conta do extrato.");
        RuleFor(x => x.NomeDoArquivo).MaximumLength(200);
        RuleFor(x => x.ConteudoBase64).NotEmpty().WithMessage("Escolha o arquivo OFX.");
    }
}

internal sealed class ConciliarRequestValidator : AbstractValidator<ConciliarRequest>
{
    public ConciliarRequestValidator()
    {
        RuleFor(x => x.TituloIds).NotEmpty().WithMessage("Escolha ao menos um título.");
        RuleFor(x => x.TituloIds).Must(ids => ids is null || ids.Count <= 200).WithMessage("No máximo 200 títulos por conciliação.");
    }
}

internal sealed class DesfazerRequestValidator : AbstractValidator<DesfazerRequest>
{
    public DesfazerRequestValidator()
    {
        RuleFor(x => x.Motivo).MaximumLength(300);
    }
}

internal sealed class VincularRequestValidator : AbstractValidator<VincularRequest>
{
    public VincularRequestValidator()
    {
        RuleFor(x => x.BaixaIds).NotEmpty().WithMessage("Escolha ao menos uma baixa.");
        RuleFor(x => x.BaixaIds).Must(ids => ids is null || ids.Count <= 200).WithMessage("No máximo 200 baixas por vez.");
    }
}

internal sealed class IgnorarRequestValidator : AbstractValidator<IgnorarRequest>
{
    public IgnorarRequestValidator()
    {
        RuleFor(x => x.Motivo).MaximumLength(300);
    }
}

internal sealed class TransferenciaRequestValidator : AbstractValidator<TransferenciaRequest>
{
    public TransferenciaRequestValidator()
    {
        RuleFor(x => x.ContaDeOrigemId).NotEmpty().WithMessage("Informe a conta de origem.");
        RuleFor(x => x.ContaDeDestinoId).NotEmpty().WithMessage("Informe a conta de destino.");
        RuleFor(x => x.Data).NotEmpty().WithMessage("Informe a data.");
        RuleFor(x => x.Valor).DinheiroPositivo();
        RuleFor(x => x.Observacao).MaximumLength(100);
    }
}

internal sealed class AjusteRequestValidator : AbstractValidator<AjusteRequest>
{
    public AjusteRequestValidator()
    {
        RuleFor(x => x.ContaBancariaId).NotEmpty().WithMessage("Informe a conta.");
        RuleFor(x => x.Data).NotEmpty().WithMessage("Informe a data.");
        RuleFor(x => x.Valor).NotEqual(0).WithMessage("Informe um valor diferente de zero.").Dinheiro();
        RuleFor(x => x.Motivo).NotEmpty().WithMessage("Explique o motivo do ajuste.").MaximumLength(150);
    }
}
