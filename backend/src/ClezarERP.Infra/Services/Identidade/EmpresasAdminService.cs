using ClezarERP.Application.Estoque.Imagens;
using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Application.Identidade.Administracao;
using ClezarERP.Domain.Entities.Identidade;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Listagem;
using ClezarERP.Infra.Services.Comum;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Identidade;

public sealed class EmpresasAdminService(ClezarDbContext db, IArmazenamentoDeImagens armazenamento) : IEmpresasAdminService, IMinhasEmpresasService
{
    /// <summary>A logo é pequena (o desktop a reduz antes de enviar).</summary>
    public const int TamanhoMaximoDaLogo = 512 * 1024;

    private static readonly MapaDeListagem<Empresa> Mapa = new MapaDeListagem<Empresa>(e => e.Id)
        .Busca(e => e.Nome)
        .Ordenavel("nome", e => e.Nome, padrao: true)
        .Ordenavel("criadoEm", e => e.CriadoEm)
        .FiltroTexto("nome", e => e.Nome)
        .FiltroIgual("ativo", e => e.Ativa, ConversoresDeFiltro.Booleano);

    public Task<PaginaDeResultado<EmpresaDto>> ListarAsync(ParametrosDeListagem parametros, CancellationToken ct) =>
        ListarAsync(db.Empresas, parametros, ct);

    public Task<PaginaDeResultado<EmpresaDto>> ListarMinhasAsync(Guid usuarioId, ParametrosDeListagem parametros, CancellationToken ct) =>
        ListarAsync(DoUsuario(usuarioId), parametros, ct);

    public async Task<ResultadoAdmin<EmpresaDto>> ObterMinhaAsync(Guid usuarioId, Guid id, CancellationToken ct) =>
        await DoUsuario(usuarioId).AnyAsync(e => e.Id == id, ct)
            ? await ObterAsync(id, ct)
            : ResultadoAdmin.Erro<EmpresaDto>(FalhaAdmin.NaoEncontrado);

    public async Task<ResultadoAdmin<EmpresaDto>> AtualizarMinhaAsync(Guid usuarioId, Guid id, DadosDaEmpresa dados, uint versao, CancellationToken ct) =>
        await DoUsuario(usuarioId).AnyAsync(e => e.Id == id, ct)
            ? await AtualizarAsync(id, dados, versao, ct)
            : ResultadoAdmin.Erro<EmpresaDto>(FalhaAdmin.NaoEncontrado);

    /// <summary>A tabela de empresas é global (sem RLS): é este filtro que separa as de cada usuário.</summary>
    private IQueryable<Empresa> DoUsuario(Guid usuarioId) => db.Empresas.Where(e => e.Ativa && e.Usuarios.Any(v => v.UsuarioId == usuarioId));

    private async Task<PaginaDeResultado<EmpresaDto>> ListarAsync(IQueryable<Empresa> empresas, ParametrosDeListagem parametros, CancellationToken ct)
    {
        // O banco devolve a chave do arquivo; o endereço é montado depois, fora da consulta.
        var pagina = await empresas.AsNoTracking().ListarAsync(Mapa, parametros, e => new EmpresaDto(e.Id, e.Nome, e.Ativa, e.Version, e.LogoChave, e.Cor, e.Whatsapp, e.Instagram, e.Endereco), ct);
        return new PaginaDeResultado<EmpresaDto>([.. pagina.Itens.Select(e => e with { LogoUrl = Url(e.LogoUrl) })], pagina.Total);
    }

    public async Task<ResultadoAdmin<EmpresaDto>> ObterAsync(Guid id, CancellationToken ct)
    {
        var empresa = await db.Empresas.AsNoTracking().SingleOrDefaultAsync(e => e.Id == id, ct);
        return empresa is null ? ResultadoAdmin.Erro<EmpresaDto>(FalhaAdmin.NaoEncontrado) : ResultadoAdmin.Ok(Mapear(empresa));
    }

    public async Task<ResultadoAdmin<EmpresaDto>> CriarAsync(DadosDaEmpresa dados, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(dados);
        var empresa = new Empresa();
        Preencher(empresa, dados);
        db.Empresas.Add(empresa);
        return await SalvarAsync(empresa, dados.LogoBase64, ct);
    }

    public async Task<ResultadoAdmin<EmpresaDto>> AtualizarAsync(Guid id, DadosDaEmpresa dados, uint versao, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(dados);
        var empresa = await db.Empresas.SingleOrDefaultAsync(e => e.Id == id, ct);
        if (empresa is null)
        {
            return ResultadoAdmin.Erro<EmpresaDto>(FalhaAdmin.NaoEncontrado);
        }

        db.Entry(empresa).Property(e => e.Version).OriginalValue = versao;
        Preencher(empresa, dados);
        return await SalvarAsync(empresa, dados.LogoBase64, ct);
    }

    /// <summary>
    /// Grava a empresa e, se veio, a logo. Como nas fotos de produto, o arquivo vai primeiro e é apagado se o banco falhar; o
    /// antigo só sai depois de o banco já apontar para o novo.
    /// </summary>
    private async Task<ResultadoAdmin<EmpresaDto>> SalvarAsync(Empresa empresa, string? logoBase64, CancellationToken ct)
    {
        var anterior = empresa.LogoChave;
        string? nova = null;
        if (logoBase64 is { Length: > 0 })
        {
            if (!ImagemEmBase64.TentarLer(logoBase64, TamanhoMaximoDaLogo, out var conteudo, out var tipo, out var extensao))
            {
                return ResultadoAdmin.Erro<EmpresaDto>(FalhaAdmin.LogoInvalida);
            }

            nova = $"{empresa.Id}/logo-{Guid.NewGuid():N}.{extensao}";
            await armazenamento.SalvarAsync(nova, conteudo, tipo, ct);
        }

        if (logoBase64 is not null)
        {
            empresa.LogoChave = nova;
        }

        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch when (nova is not null)
        {
            await armazenamento.ExcluirAsync(nova, CancellationToken.None);
            throw;
        }

        if (anterior is not null && anterior != empresa.LogoChave)
        {
            // Já saiu do banco: se apagar falhar, sobra só um arquivo órfão.
            try
            {
                await armazenamento.ExcluirAsync(anterior, ct);
            }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or Amazon.S3.AmazonS3Exception)
            {
            }
        }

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

    private static void Preencher(Empresa empresa, DadosDaEmpresa dados)
    {
        empresa.Nome = dados.Nome.Trim();
        empresa.Cor = Opcional(dados.Cor)?.ToLowerInvariant();
        empresa.Whatsapp = Opcional(new string([.. (dados.Whatsapp ?? "").Where(char.IsAsciiDigit)]));
        empresa.Instagram = Opcional(dados.Instagram?.Trim().TrimStart('@'));
        empresa.Endereco = Opcional(dados.Endereco);
    }

    private static string? Opcional(string? texto) => string.IsNullOrWhiteSpace(texto) ? null : texto.Trim();

    private string? Url(string? chave) => chave is null ? null : armazenamento.UrlDe(chave);

    private EmpresaDto Mapear(Empresa e) => new(e.Id, e.Nome, e.Ativa, e.Version, Url(e.LogoChave), e.Cor, e.Whatsapp, e.Instagram, e.Endereco);
}
