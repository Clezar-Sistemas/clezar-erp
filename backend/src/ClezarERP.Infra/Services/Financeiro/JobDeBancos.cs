using System.Net.Http.Json;
using System.Text.Json.Serialization;
using ClezarERP.Application.Financeiro.Bancos;
using ClezarERP.Application.Plataforma.Jobs;

namespace ClezarERP.Infra.Services.Financeiro;

/// <summary>
/// Consulta a lista de bancos do Brasil (Banco Central, pela BrasilAPI) e a guarda num JSON no servidor; a busca de banco lê
/// desse JSON. Quem dispara é o administrador. Se a consulta voltar vazia ou curta demais, o JSON atual é mantido.
/// </summary>
public sealed class JobDeBancos(IHttpClientFactory http, IListaDeBancos lista) : IJobDeAdministracao
{
    public const string NomeDoCliente = "brasilapi";

    public const string Endereco = "https://brasilapi.com.br/api/banks/v1";

    /// <summary>A lista real tem mais de 400 instituições; abaixo disso a resposta não é confiável.</summary>
    private const int MinimoConfiavel = 100;

    public string Chave => "bancos";

    public string Nome => "Consultar bancos";

    public string Descricao => "Busca a lista de bancos do Brasil (Banco Central) e guarda no servidor. A busca de banco nas contas bancárias passa a usar a lista nova.";

    public async Task<string> ExecutarAsync(CancellationToken ct)
    {
        var cliente = http.CreateClient(NomeDoCliente);
        var recebidos = await cliente.GetFromJsonAsync<List<BancoDaApi>>(Endereco, ct) ?? [];

        // Só instituições com código de compensação (COMPE): as sem código (infraestrutura da B3) não fazem conta.
        var bancos = recebidos
            .Where(b => b.Code is not null)
            .Select(b => new BancoDto(Guid.Empty, b.Code!.Value.ToString("000", System.Globalization.CultureInfo.InvariantCulture), (b.Ispb ?? "").PadLeft(8, '0'), (b.FullName ?? b.Name ?? "").Trim()))
            .Where(b => b.Nome.Length > 0)
            .GroupBy(b => b.Codigo)
            .Select(g => g.First())
            .ToList();

        if (bancos.Count < MinimoConfiavel)
        {
            throw new InvalidOperationException($"A consulta trouxe só {bancos.Count} bancos; a lista atual foi mantida.");
        }

        await lista.SubstituirAsync(bancos, Endereco, ct);
        return $"{bancos.Count} bancos atualizados.";
    }

    private sealed record BancoDaApi(
        [property: JsonPropertyName("ispb")] string? Ispb,
        [property: JsonPropertyName("name")] string? Name,
        [property: JsonPropertyName("code")] int? Code,
        [property: JsonPropertyName("fullName")] string? FullName);
}
