using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Application.Identidade.Administracao;
using ClezarERP.Domain.Entities.Identidade;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Listagem;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Identidade;

public sealed class EmpresasAdminService(ClezarDbContext db) : IEmpresasAdminService
{
    private static readonly MapaDeListagem<Empresa> Mapa = new MapaDeListagem<Empresa>(e => e.Id)
        .Busca(e => e.Nome)
        .Ordenavel("nome", e => e.Nome, padrao: true)
        .Ordenavel("criadoEm", e => e.CriadoEm)
        .FiltroTexto("nome", e => e.Nome)
        .FiltroIgual("ativo", e => e.Ativa, ConversoresDeFiltro.Booleano);

    public Task<PaginaDeResultado<EmpresaDto>> ListarAsync(ParametrosDeListagem parametros, CancellationToken ct) =>
        db.Empresas.AsNoTracking().ListarAsync(Mapa, parametros, e => new EmpresaDto(e.Id, e.Nome, e.Ativa, e.Version), ct);

    public async Task<ResultadoAdmin<EmpresaDto>> ObterAsync(Guid id, CancellationToken ct)
    {
        var empresa = await db.Empresas.AsNoTracking().SingleOrDefaultAsync(e => e.Id == id, ct);
        return empresa is null ? ResultadoAdmin.Erro<EmpresaDto>(FalhaAdmin.NaoEncontrado) : ResultadoAdmin.Ok(Mapear(empresa));
    }

    public async Task<EmpresaDto> CriarAsync(string nome, CancellationToken ct)
    {
        var empresa = new Empresa { Nome = nome.Trim() };
        db.Empresas.Add(empresa);
        await db.SaveChangesAsync(ct);
        return Mapear(empresa);
    }

    public async Task<ResultadoAdmin<EmpresaDto>> AtualizarAsync(Guid id, string nome, uint versao, CancellationToken ct)
    {
        var empresa = await db.Empresas.SingleOrDefaultAsync(e => e.Id == id, ct);
        if (empresa is null)
        {
            return ResultadoAdmin.Erro<EmpresaDto>(FalhaAdmin.NaoEncontrado);
        }

        db.Entry(empresa).Property(e => e.Version).OriginalValue = versao;
        empresa.Nome = nome.Trim();
        await db.SaveChangesAsync(ct);
        return ResultadoAdmin.Ok(Mapear(empresa));
    }

    public async Task<ResultadoAdmin<EmpresaDto>> AlterarSituacaoAsync(Guid id, bool ativo, CancellationToken ct)
    {
        var empresa = await db.Empresas.SingleOrDefaultAsync(e => e.Id == id, ct);
        if (empresa is null)
        {
            return ResultadoAdmin.Erro<EmpresaDto>(FalhaAdmin.NaoEncontrado);
        }

        empresa.Ativa = ativo;
        await db.SaveChangesAsync(ct);
        return ResultadoAdmin.Ok(Mapear(empresa));
    }

    private static EmpresaDto Mapear(Empresa e) => new(e.Id, e.Nome, e.Ativa, e.Version);
}
