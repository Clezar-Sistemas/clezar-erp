using ClezarERP.Domain.Entities.Identidade;

namespace ClezarERP.Infra.Services.Identidade;

/// <summary>Bloqueio progressivo por tentativas erradas: a partir da quinta, 1 minuto, dobrando a cada erro até 1 hora.</summary>
public static class BloqueioDeLogin
{
    private const int FalhasParaBloquear = 5;

    private const double LimiteEmMinutos = 60;

    public static void RegistrarFalha(Usuario usuario, DateTime agora)
    {
        usuario.TentativasFalhas++;
        if (usuario.TentativasFalhas >= FalhasParaBloquear)
        {
            var minutos = Math.Min(Math.Pow(2, usuario.TentativasFalhas - FalhasParaBloquear), LimiteEmMinutos);
            usuario.BloqueadoAte = agora.AddMinutes(minutos);
        }
    }
}
