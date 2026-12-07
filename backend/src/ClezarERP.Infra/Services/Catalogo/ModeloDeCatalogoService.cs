using System.Linq.Expressions;
using System.Text.Json;
using ClezarERP.Application.Catalogo;
using ClezarERP.Application.Estoque.Imagens;
using ClezarERP.Domain.Entities.Catalogo;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Services.Comum;

namespace ClezarERP.Infra.Services.Catalogo;

public sealed class ModeloDeCatalogoService(ClezarDbContext db, IArmazenamentoDeImagens armazenamento)
    : CadastroComNomeService<ModeloDeCatalogo, ModeloDeCatalogoDto, ModeloDeCatalogoResumoDto, ModeloDeCatalogoRequest>(db), IModeloDeCatalogoService
{
    private const string CampoDaImagem = "imagemChave";

    protected override Expression<Func<ModeloDeCatalogo, ModeloDeCatalogoResumoDto>> Resumir => m => new(m.Id, m.Nome, m.Ativo);

    protected override void Aplicar(ModeloDeCatalogo registro, ModeloDeCatalogoRequest dados) => registro.Documento = dados.Documento.GetRawText();

    protected override ModeloDeCatalogoDto Mapear(ModeloDeCatalogo m)
    {
        using var json = JsonDocument.Parse(m.Documento);
        var documento = json.RootElement.Clone();

        // Só as chaves desta empresa viram endereço: o documento vem do cliente e não decide o que mostrar de outra.
        var prefixo = $"{Contexto.EmpresaAtual}/";
        var imagens = Chaves(documento).Where(c => c.StartsWith(prefixo, StringComparison.Ordinal)).Distinct().ToDictionary(c => c, armazenamento.UrlDe);
        return new(m.Id, m.Nome, m.Ativo, m.Version, documento, imagens);
    }

    private static IEnumerable<string> Chaves(JsonElement elemento) => elemento.ValueKind switch
    {
        JsonValueKind.Object => elemento.EnumerateObject().SelectMany(p =>
            p.Name == CampoDaImagem && p.Value.ValueKind == JsonValueKind.String ? [p.Value.GetString()!] : Chaves(p.Value)),
        JsonValueKind.Array => elemento.EnumerateArray().SelectMany(Chaves),
        _ => [],
    };
}
