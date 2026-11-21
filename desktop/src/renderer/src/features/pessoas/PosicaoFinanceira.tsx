import { useEffect, useState } from "react";
import { clienteApi } from "@/shared/lib/api";
import { formatarCentavos } from "@/shared/inputs/dinheiro";
import { cn } from "@/shared/lib/utils";
import type { components } from "@comum/api/schema";

type Posicao = components["schemas"]["PosicaoFinanceiraDto"];

const emReais = (valor: number | string) => formatarCentavos(Math.round(Number(valor) * 100));

function Linha({ rotulo, valor, perigo }: { rotulo: string; valor: number | string; perigo?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-borda py-1.5 last:border-b-0">
      <dt className="text-sm text-suave">{rotulo}</dt>
      <dd className={cn("text-sm font-medium tabular-nums", perigo && Number(valor) > 0 && "text-perigo")}>{emReais(valor)}</dd>
    </div>
  );
}

/**
 * Quanto a pessoa deve à empresa (contas a receber) e quanto a empresa deve a ela (contas a pagar), com o que já foi recebido ou pago.
 * Só leitura: lê direto da API do financeiro (as features não importam umas das outras). Sem nada lançado, não ocupa lugar.
 */
export function PosicaoFinanceira({ pessoaId }: { pessoaId: string }) {
  const [posicao, setPosicao] = useState<Posicao | null>(null);

  useEffect(() => {
    let atual = true;
    // Falhar aqui não atrapalha o cadastro: a seção simplesmente não aparece.
    void (async () => {
      try {
        const { data } = await clienteApi().GET("/api/financeiro/posicao/{pessoaId}", { params: { path: { pessoaId } } });
        if (atual) setPosicao(data ?? null);
      } catch {
        // sem posição
      }
    })();
    return () => {
      atual = false;
    };
  }, [pessoaId]);

  if (!posicao) return null;
  const aReceber = Number(posicao.aReceberAberto) !== 0 || Number(posicao.jaRecebido) !== 0;
  const aPagar = Number(posicao.aPagarAberto) !== 0 || Number(posicao.jaPago) !== 0;
  if (!aReceber && !aPagar) return <p className="text-sm text-suave sm:col-span-2">Nenhuma conta a receber nem a pagar com esta pessoa.</p>;

  return (
    <div className="flex flex-col gap-6 sm:col-span-2 sm:flex-row sm:gap-10">
      {aReceber && (
        <dl aria-label="A receber" className="min-w-64 flex-1">
          <Linha rotulo="A receber em aberto" valor={posicao.aReceberAberto} />
          <Linha rotulo="Vencido" valor={posicao.aReceberVencido} perigo />
          <Linha rotulo="Já recebido" valor={posicao.jaRecebido} />
        </dl>
      )}
      {aPagar && (
        <dl aria-label="A pagar" className="min-w-64 flex-1">
          <Linha rotulo="A pagar em aberto" valor={posicao.aPagarAberto} />
          <Linha rotulo="Vencido" valor={posicao.aPagarVencido} perigo />
          <Linha rotulo="Já pago" valor={posicao.jaPago} />
        </dl>
      )}
    </div>
  );
}
