using ClezarERP.Application.Comum.Abstractions;
using ClezarERP.Domain.Numeracao;
using ClezarERP.Infra.Data;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Comum.Numeracao;

public sealed class NumeracaoService(ClezarDbContext db, ITenantContext tenant, TimeProvider relogio) : INumeracao
{
    public async Task<long> ProximoNumeroAsync(TipoDeNumeracao tipo, CancellationToken ct)
    {
        var empresa = tenant.EmpresaId ?? throw new InvalidOperationException("Numeração sem empresa na sessão.");
        if (db.Database.CurrentTransaction is null)
        {
            // Fora de transação o número seria confirmado sozinho e, se o documento falhasse, ficaria um buraco.
            throw new InvalidOperationException("O número precisa ser reservado dentro da transação que grava o documento.");
        }

        var agora = relogio.GetUtcNow().UtcDateTime;
        var chave = tipo.Chave();

        // Um único comando: cria a sequência na primeira vez ou soma 1, travando a linha até o fim da transação.
        // Quem pede ao mesmo tempo espera a vez, então não há número repetido.
        var numeros = await db.Database.SqlQuery<long>($"""
            INSERT INTO sequencias_numeracao (id, empresa_id, tipo, ultimo, criado_em, atualizado_em)
            VALUES ({Guid.CreateVersion7()}, {empresa}, {chave}, 1, {agora}, {agora})
            ON CONFLICT (empresa_id, tipo)
            DO UPDATE SET ultimo = sequencias_numeracao.ultimo + 1, atualizado_em = {agora}
            RETURNING ultimo AS "Value"
            """).ToListAsync(ct);

        return numeros.Single();
    }
}
