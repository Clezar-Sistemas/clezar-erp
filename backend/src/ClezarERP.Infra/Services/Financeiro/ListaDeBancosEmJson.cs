using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using ClezarERP.Application.Financeiro.Bancos;
using ClezarERP.Application.Plataforma.Dados;
using Microsoft.Extensions.Options;

namespace ClezarERP.Infra.Services.Financeiro;

/// <summary>
/// A lista de bancos num arquivo JSON no servidor (<c>{Dados:Pasta}/bancos.json</c>). Sem o arquivo, vale a lista embutida na
/// aplicação. Relê o arquivo sozinha quando ele muda. O id de cada banco é fixo (derivado do código COMPE): o mesmo banco tem
/// sempre o mesmo id, em qualquer servidor e depois de cada atualização.
/// </summary>
public sealed class ListaDeBancosEmJson(IOptions<DadosOptions> dados) : IListaDeBancos
{
    private static readonly Guid Espaco = Guid.Parse("6d1f3a52-9b0e-4c7a-8f3d-2a5c7e9b1d40");
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { WriteIndented = true };

    private readonly object _trava = new();
    private Lista? _atual;

    private string CaminhoDoArquivo => Path.Combine(dados.Value.PastaEfetiva, "bancos.json");

    public IReadOnlyList<BancoDto> Todos() => Carregar().Bancos;

    public BancoDto? Obter(Guid id) => Carregar().PorId.GetValueOrDefault(id);

    public async Task SubstituirAsync(IReadOnlyList<BancoDto> bancos, string fonte, CancellationToken ct)
    {
        var conteudo = new ArquivoDeBancos(DateTime.UtcNow, fonte, [.. bancos.Select(b => new BancoNoArquivo(b.Codigo, b.Ispb, b.Nome))]);
        Directory.CreateDirectory(dados.Value.PastaEfetiva);

        // Grava num arquivo temporário e troca: quem lê nunca vê o arquivo pela metade.
        var temporario = $"{CaminhoDoArquivo}.{Guid.NewGuid():N}.tmp";
        try
        {
            await File.WriteAllTextAsync(temporario, JsonSerializer.Serialize(conteudo, Json), Encoding.UTF8, ct);
            File.Move(temporario, CaminhoDoArquivo, overwrite: true);
        }
        finally
        {
            File.Delete(temporario);
        }

        lock (_trava)
        {
            _atual = null;
        }
    }

    /// <summary>O mesmo código COMPE dá sempre o mesmo id (UUID v8, derivado por SHA-256).</summary>
    public static Guid IdDoBanco(string codigo)
    {
        var nome = Encoding.UTF8.GetBytes($"banco:{codigo}");
        var espaco = Espaco.ToByteArray(bigEndian: true);
        var hash = SHA256.HashData([.. espaco, .. nome]);
        var bytes = hash[..16];
        bytes[6] = (byte)((bytes[6] & 0x0F) | 0x80);
        bytes[8] = (byte)((bytes[8] & 0x3F) | 0x80);
        return new Guid(bytes, bigEndian: true);
    }

    private Lista Carregar()
    {
        var marca = File.Exists(CaminhoDoArquivo) ? File.GetLastWriteTimeUtc(CaminhoDoArquivo) : DateTime.MinValue;
        lock (_trava)
        {
            if (_atual is { } atual && atual.Marca == marca)
            {
                return atual;
            }

            var conteudo = marca == DateTime.MinValue ? LerEmbutida() : LerDoDisco();
            var bancos = conteudo.Bancos
                .Select(b => new BancoDto(IdDoBanco(b.Codigo), b.Codigo, b.Ispb, b.Nome))
                .OrderBy(b => b.Codigo, StringComparer.Ordinal)
                .ToList();
            return _atual = new Lista(marca, bancos, bancos.ToDictionary(b => b.Id));
        }
    }

    private ArquivoDeBancos LerDoDisco()
    {
        using var fluxo = File.OpenRead(CaminhoDoArquivo);
        return JsonSerializer.Deserialize<ArquivoDeBancos>(fluxo, Json) ?? throw new InvalidDataException("bancos.json vazio.");
    }

    private static ArquivoDeBancos LerEmbutida()
    {
        using var fluxo = Assembly.GetExecutingAssembly().GetManifestResourceStream("ClezarERP.Infra.Services.Plataforma.bancos-padrao.json")
            ?? throw new InvalidOperationException("A lista de bancos embutida não foi encontrada.");
        return JsonSerializer.Deserialize<ArquivoDeBancos>(fluxo, Json)!;
    }

    private sealed record Lista(DateTime Marca, IReadOnlyList<BancoDto> Bancos, Dictionary<Guid, BancoDto> PorId);

    private sealed record BancoNoArquivo(string Codigo, string Ispb, string Nome);

    private sealed record ArquivoDeBancos(DateTime AtualizadoEm, string Fonte, List<BancoNoArquivo> Bancos);
}
