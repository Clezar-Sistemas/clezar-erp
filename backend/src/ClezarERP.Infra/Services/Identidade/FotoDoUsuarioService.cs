using ClezarERP.Application.Estoque.Imagens;
using ClezarERP.Application.Identidade.Foto;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Services.Comum;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Identidade;

/// <summary>A foto da conta. É do usuário, não da empresa: vale em todas, e por isso fica fora da pasta de qualquer uma.</summary>
public sealed class FotoDoUsuarioService(ClezarDbContext db, IArmazenamentoDeImagens armazenamento) : IFotoDoUsuarioService
{
    public async Task<FotoDoUsuarioDto?> TrocarAsync(Guid usuarioId, string dadosBase64, CancellationToken ct)
    {
        var usuario = await db.Usuarios.SingleAsync(u => u.Id == usuarioId, ct);
        var troca = await TrocaDeFoto.PrepararAsync(armazenamento, usuario, dadosBase64, $"usuarios/{usuarioId}", ct);
        if (troca is null)
        {
            return null;
        }

        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch
        {
            await troca.DesfazerAsync();
            throw;
        }

        await troca.ConcluirAsync(ct);
        return new(usuario.FotoChave is null ? null : armazenamento.UrlDe(usuario.FotoChave));
    }
}
