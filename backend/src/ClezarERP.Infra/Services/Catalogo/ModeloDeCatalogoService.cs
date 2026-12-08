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
    protected override Expression<Func<ModeloDeCatalogo, ModeloDeCatalogoResumoDto>> Resumir => m => new(m.Id, m.Nome, m.Ativo);

    protected override void Aplicar(ModeloDeCatalogo registro, ModeloDeCatalogoRequest dados) => registro.Documento = dados.Documento.GetRawText();

    protected override ModeloDeCatalogoDto Mapear(ModeloDeCatalogo m)
    {
        using var json = JsonDocument.Parse(m.Documento);
        var documento = json.RootElement.Clone();

        var imagens = ImagensDoDocumento.Chaves(documento, Contexto.EmpresaAtual).ToDictionary(c => c, armazenamento.UrlDe);
        return new(m.Id, m.Nome, m.Ativo, m.Version, documento, imagens);
    }
}
