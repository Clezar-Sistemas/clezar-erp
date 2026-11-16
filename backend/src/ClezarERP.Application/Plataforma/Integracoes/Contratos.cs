namespace ClezarERP.Application.Plataforma.Integracoes;

/// <summary>Um campo que o administrador preenche numa integração. <c>Segredo</c> nunca volta para a tela depois de salvo.</summary>
public sealed record CampoDeIntegracao(string Chave, string Rotulo, bool Segredo, bool Obrigatorio, string? Ajuda = null);

/// <summary>Uma integração possível, descrita no catálogo. Integração nova = uma linha no catálogo, sem tela nova.</summary>
public sealed record ProvedorDeIntegracao(string Chave, string Nome, string Grupo, string Descricao, IReadOnlyList<CampoDeIntegracao> Campos);

public sealed record CampoDaIntegracaoDto(string Chave, string Rotulo, bool Segredo, bool Obrigatorio, string? Ajuda, string? Valor, bool Preenchido);

/// <summary>`Id` é a chave do provedor. `Versao` é 0 enquanto a integração nunca foi salva.</summary>
public sealed record IntegracaoDto(string Id, string Nome, string Grupo, string Descricao, bool Ativo, bool Configurada, IReadOnlyList<CampoDaIntegracaoDto> Campos, uint Versao);

public enum FalhaIntegracao
{
    NaoEncontrada,

    /// <summary>Ativar exige todos os campos obrigatórios preenchidos; a lista diz quais faltam.</summary>
    CamposObrigatorios,

    /// <summary>Veio um campo que o provedor não tem.</summary>
    CampoDesconhecido,
}

public sealed record ResultadoIntegracao(IntegracaoDto? Valor, FalhaIntegracao? Falha, IReadOnlyList<string> Campos)
{
    public bool Sucesso => Falha is null;

    public static ResultadoIntegracao Ok(IntegracaoDto valor) => new(valor, null, []);

    public static ResultadoIntegracao Erro(FalhaIntegracao falha, params string[] campos) => new(null, falha, campos);
}

/// <summary>As integrações que existem (catálogo no código).</summary>
public interface ICatalogoDeIntegracoes
{
    IReadOnlyList<ProvedorDeIntegracao> Todos { get; }

    ProvedorDeIntegracao? Buscar(string chave);
}

/// <summary>Administração das integrações: o que o administrador vê e grava.</summary>
public interface IIntegracoesAdminService
{
    Task<IReadOnlyList<IntegracaoDto>> ListarAsync(CancellationToken ct);

    Task<ResultadoIntegracao> ObterAsync(string chave, CancellationToken ct);

    /// <summary>Campo secreto em branco mantém o valor já salvo; campo comum em branco apaga.</summary>
    Task<ResultadoIntegracao> SalvarAsync(string chave, bool ativo, IReadOnlyDictionary<string, string?> valores, uint? versao, CancellationToken ct);
}

/// <summary>
/// O que o resto da aplicação usa de uma integração: os valores (já decifrados) de uma integração <b>ativa e completa</b>, ou nulo.
/// Fica em memória e é atualizada ao salvar; leitura síncrona porque quem consome (a URL de uma imagem) não espera banco.
/// </summary>
public interface IConfiguracaoDeIntegracoes
{
    IReadOnlyDictionary<string, string>? Obter(string chave);

    Task RecarregarAsync(CancellationToken ct);
}

/// <summary>Cifra os segredos das integrações antes de gravar no banco.</summary>
public interface IProtetorDeSegredos
{
    string Proteger(string texto);

    /// <summary>Nulo quando o texto não pode ser lido (chave perdida): o campo conta como não preenchido.</summary>
    string? Revelar(string protegido);
}
