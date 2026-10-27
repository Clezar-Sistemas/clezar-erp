namespace ClezarERP.Domain.Excecoes;

/// <summary>Violação de regra de negócio, com mensagem segura para exibir ao usuário (HTTP 422).</summary>
public class RegraDeNegocioException : Exception
{
    public RegraDeNegocioException(string mensagem)
        : base(mensagem)
    {
    }

    public RegraDeNegocioException()
    {
    }

    public RegraDeNegocioException(string mensagem, Exception innerException)
        : base(mensagem, innerException)
    {
    }
}
