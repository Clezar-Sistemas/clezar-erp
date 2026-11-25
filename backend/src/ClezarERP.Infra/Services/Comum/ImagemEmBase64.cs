namespace ClezarERP.Infra.Services.Comum;

/// <summary>Lê uma imagem em base64 e descobre o tipo pelos primeiros bytes (JPEG, PNG ou WebP), sem acreditar no que o remetente declarou.</summary>
internal static class ImagemEmBase64
{
    public static bool TentarLer(string? base64, int tamanhoMaximo, out byte[] conteudo, out string tipo, out string extensao)
    {
        conteudo = [];
        tipo = "";
        extensao = "";
        if (string.IsNullOrWhiteSpace(base64) || base64.Length > (long)tamanhoMaximo * 4 / 3 + 8)
        {
            return false;
        }

        try
        {
            conteudo = Convert.FromBase64String(base64.Trim());
        }
        catch (FormatException)
        {
            return false;
        }

        if (conteudo.Length == 0 || conteudo.Length > tamanhoMaximo)
        {
            return false;
        }

        if (conteudo is [0xFF, 0xD8, 0xFF, ..])
        {
            (tipo, extensao) = ("image/jpeg", "jpg");
        }
        else if (conteudo is [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, ..])
        {
            (tipo, extensao) = ("image/png", "png");
        }
        else if (conteudo.Length > 12 && conteudo.AsSpan(0, 4).SequenceEqual("RIFF"u8) && conteudo.AsSpan(8, 4).SequenceEqual("WEBP"u8))
        {
            (tipo, extensao) = ("image/webp", "webp");
        }
        else
        {
            return false;
        }

        return true;
    }
}
