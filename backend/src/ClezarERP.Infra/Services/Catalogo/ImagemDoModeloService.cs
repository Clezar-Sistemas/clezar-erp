using System.Text.Json;
using ClezarERP.Application.Catalogo;
using ClezarERP.Application.Estoque.Imagens;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Services.Comum;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Catalogo;

public sealed class ImagemDoModeloService(ClezarDbContext db, IArmazenamentoDeImagens armazenamento) : IImagemDoModeloService
{
    public const int TamanhoMaximoEmBytes = 3 * 1024 * 1024;

    public async Task<ArquivosDoModeloDto?> LerAsync(Guid modeloId, CancellationToken ct)
    {
        var texto = await db.ModelosDeCatalogo.Where(m => m.Id == modeloId).Select(m => m.Documento).FirstOrDefaultAsync(ct);
        if (texto is null)
        {
            return null;
        }

        using var documento = JsonDocument.Parse(texto);
        var imagens = new Dictionary<string, string>();
        foreach (var chave in ImagensDoDocumento.Chaves(documento.RootElement, db.EmpresaAtual))
        {
            if (await armazenamento.LerAsync(chave, ct) is { } conteudo)
            {
                imagens[chave] = Convert.ToBase64String(conteudo);
            }
        }

        return new(imagens);
    }

    public async Task<ImagemDoModeloDto?> EnviarAsync(ImagemRequest dados, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(dados);
        if (!ImagemEmBase64.TentarLer(dados.DadosBase64, TamanhoMaximoEmBytes, out var conteudo, out var tipo, out var extensao))
        {
            return null;
        }

        var chave = $"{db.EmpresaAtual}/catalogo-{Guid.NewGuid():N}.{extensao}";
        await armazenamento.SalvarAsync(chave, conteudo, tipo, ct);
        return new(chave, armazenamento.UrlDe(chave));
    }
}
