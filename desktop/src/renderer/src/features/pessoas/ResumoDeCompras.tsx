import { useEffect, useState } from "react";
import { clienteApi } from "@/shared/lib/api";
import { formatarCentavos } from "@/shared/inputs/dinheiro";
import { formatarData } from "@/shared/lib/formatos";
import type { components } from "@comum/api/schema";

type Resumo = components["schemas"]["ResumoDoFornecedorDto"];

/**
 * Quanto já se comprou do fornecedor (compras registradas, sem as canceladas). Só leitura: lê direto da API de compras (as features não
 * importam umas das outras). Falhar aqui não atrapalha o cadastro: a linha simplesmente não aparece.
 */
export function ResumoDeCompras({ fornecedorId }: { fornecedorId: string }) {
  const [resumo, setResumo] = useState<Resumo | null>(null);

  useEffect(() => {
    let atual = true;
    void (async () => {
      try {
        const { data } = await clienteApi().GET("/api/compras/fornecedor/{fornecedorId}/resumo", { params: { path: { fornecedorId } } });
        if (atual) setResumo(data ?? null);
      } catch {
        // sem resumo
      }
    })();
    return () => {
      atual = false;
    };
  }, [fornecedorId]);

  if (!resumo) return null;
  if (Number(resumo.compras) === 0) return <p className="text-sm text-suave sm:col-span-2">Nenhuma compra registrada deste fornecedor.</p>;

  return (
    <dl aria-label="Compras" className="min-w-64 flex-1 sm:col-span-2">
      <div className="flex items-baseline justify-between gap-4 border-b border-borda py-1.5">
        <dt className="text-sm text-suave">Compras registradas</dt>
        <dd className="text-sm font-medium tabular-nums">{Number(resumo.compras)}</dd>
      </div>
      <div className="flex items-baseline justify-between gap-4 border-b border-borda py-1.5">
        <dt className="text-sm text-suave">Total comprado</dt>
        <dd className="text-sm font-medium tabular-nums">{formatarCentavos(Math.round(Number(resumo.totalComprado) * 100))}</dd>
      </div>
      {resumo.ultimaCompra && (
        <div className="flex items-baseline justify-between gap-4 py-1.5">
          <dt className="text-sm text-suave">Última compra</dt>
          <dd className="text-sm font-medium tabular-nums">{formatarData(resumo.ultimaCompra)}</dd>
        </div>
      )}
    </dl>
  );
}
