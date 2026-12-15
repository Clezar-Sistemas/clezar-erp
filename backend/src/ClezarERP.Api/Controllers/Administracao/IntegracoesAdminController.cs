using ClezarERP.Api.Infraestrutura.Seguranca;
using ClezarERP.Application.Plataforma.Integracoes;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers.Administracao;

/// <summary>`Valores`: campo → valor. Segredo em branco mantém o já salvo. `Versao` é obrigatória quando a integração já foi salva.</summary>
public sealed record SalvarIntegracaoRequest(bool Ativo, IReadOnlyDictionary<string, string?> Valores, uint? Versao = null);

/// <summary>Hub de integrações com terceiros (Cloudflare, e-commerce...). Só a administração.</summary>
[ApiController]
[Route("api/administracao/integracoes")]
[Authorize(Policy = PoliticasDeSeguranca.Administrador)]
public sealed class IntegracoesAdminController(IIntegracoesAdminService integracoes) : ControllerBase
{
    [HttpGet]
    public async Task<IReadOnlyList<IntegracaoDto>> Listar(CancellationToken ct) => await integracoes.ListarAsync(ct);

    [HttpGet("{chave}")]
    public async Task<ActionResult<IntegracaoDto>> Obter(string chave, CancellationToken ct) => Responder(await integracoes.ObterAsync(chave, ct));

    [HttpPut("{chave}")]
    public async Task<ActionResult<IntegracaoDto>> Salvar(string chave, SalvarIntegracaoRequest request, CancellationToken ct) =>
        Responder(await integracoes.SalvarAsync(chave, request.Ativo, request.Valores ?? new Dictionary<string, string?>(), request.Versao, ct));

    private ActionResult<IntegracaoDto> Responder(ResultadoIntegracao resultado)
    {
        if (resultado.Sucesso)
        {
            return Ok(resultado.Valor);
        }

        if (resultado.Falha == FalhaIntegracao.NaoEncontrada)
        {
            return NotFound();
        }

        var mensagem = resultado.Falha == FalhaIntegracao.CamposObrigatorios ? "Preencha para ativar a integração." : "Campo desconhecido.";
        foreach (var campo in resultado.Campos)
        {
            ModelState.AddModelError($"valores.{campo}", mensagem);
        }

        return ValidationProblem(ModelState);
    }
}
