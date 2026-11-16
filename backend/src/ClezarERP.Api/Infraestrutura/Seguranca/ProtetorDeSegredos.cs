using System.Security.Cryptography;
using ClezarERP.Application.Plataforma.Integracoes;
using Microsoft.AspNetCore.DataProtection;

namespace ClezarERP.Api.Infraestrutura.Seguranca;

/// <summary>Cifra os segredos das integrações com o Data Protection do ASP.NET. As chaves ficam na pasta de dados do servidor (<c>Dados:Pasta</c>): perdê-las faz os segredos virarem "não preenchidos".</summary>
internal sealed class ProtetorDeSegredos(IDataProtectionProvider provedor) : IProtetorDeSegredos
{
    private readonly IDataProtector _protetor = provedor.CreateProtector("ClezarERP.Integracoes.v1");

    public string Proteger(string texto) => _protetor.Protect(texto);

    public string? Revelar(string protegido)
    {
        try
        {
            return _protetor.Unprotect(protegido);
        }
        catch (CryptographicException)
        {
            return null;
        }
    }
}
