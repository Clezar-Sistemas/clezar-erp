namespace ClezarERP.Application.Estoque.Importacao;

/// <summary>
/// O campo entra na importação por planilha. O tipo (texto, número, sim/não) vem do tipo da propriedade; leitura, modelo em Excel, tutorial e
/// tela de revisão saem daqui. <c>Cadastro</c> diz que se preenche pelo nome de um registro (ver <c>FontesDeCadastro</c>).
/// </summary>
[AttributeUsage(AttributeTargets.Property)]
public sealed class ImportavelAttribute(string coluna, string rotulo, string regra) : Attribute
{
    /// <summary>O nome no cabeçalho da planilha. Num campo por tamanho, o começo dele ("estoque" vira "estoque_p").</summary>
    public string Coluna { get; } = coluna;

    public string Rotulo { get; } = rotulo;

    /// <summary>O que se aceita na célula: limites, separadores e o que acontece em branco.</summary>
    public string Regra { get; } = regra;

    public bool Obrigatorio { get; set; }

    public string? Cadastro { get; set; }
}

/// <summary>Uma lista com um item por tamanho da grade (tem <c>Tamanho</c>): cada campo anotado do item vira uma coluna por tamanho.</summary>
[AttributeUsage(AttributeTargets.Property)]
public sealed class ImportavelPorTamanhoAttribute : Attribute;

/// <summary>Sim/não que não tem coluna: fica ligado quando a lista <c>Propriedade</c> tem algum item.</summary>
[AttributeUsage(AttributeTargets.Property)]
public sealed class LigadoQuandoHouverAttribute(string propriedade) : Attribute
{
    public string Propriedade { get; } = propriedade;
}

/// <summary>O campo fica fora da planilha de propósito. Todo campo do pedido tem esta anotação ou uma das outras (um teste confere).</summary>
[AttributeUsage(AttributeTargets.Property)]
public sealed class ForaDaImportacaoAttribute(string motivo) : Attribute
{
    public string Motivo { get; } = motivo;
}
