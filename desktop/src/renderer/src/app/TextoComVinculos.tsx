import { Fragment } from "react";
import { useNavegacao } from "@/app/navegacao";
import { pedirBusca } from "@/shared/lib/buscaPedida";
import { IconeAbrir } from "@/shared/ui/icones";

/** Onde se consulta cada documento, pelo prefixo da referência: a rota da tela e a chave da lista dela. */
const CONSULTAS: Record<string, { rota: string; lista: string }> = {
  VEN: { rota: "vendas/vendas", lista: "vendas" },
  ENC: { rota: "encomendas/encomendas", lista: "encomendas" },
  FIC: { rota: "fichas/fichas", lista: "fichas" },
  CMP: { rota: "compras/compras", lista: "compras" },
  CR: { rota: "financeiro/contas-a-receber", lista: "contas-a-receber" },
  CP: { rota: "financeiro/contas-a-pagar", lista: "contas-a-pagar" },
};

// O nome do tipo antes da referência ("Venda VEN-000111", "Cancelamento da venda VEN-000111"): o prefixo já diz qual é.
const TIPO_ANTES = /(?:\bd[ao]\s+)?\b(?:venda|compra|encomenda|ficha)\s+(?=(?:VEN|CMP|ENC|FIC)-\d)/gi;
const REFERENCIA = /\b((?:VEN|ENC|FIC|CMP|CR|CP)-\d+(?:\/\d+)?)\b/i;

/** Um texto com referências de documentos: mostra só o número de cada um, que abre a consulta dele já filtrada. */
export function TextoComVinculos({ texto }: { texto: string }) {
  const { abrir } = useNavegacao();

  async function consultar(referencia: string) {
    const consulta = CONSULTAS[referencia.split("-")[0]!]!;
    if (await abrir(consulta.rota)) pedirBusca(consulta.lista, referencia);
  }

  // O split com grupo de captura intercala: texto, referência, texto...
  const partes = texto.replace(TIPO_ANTES, "").split(new RegExp(REFERENCIA, "gi"));

  return (
    <>
      {partes.map((parte, i) => {
        if (i % 2 === 0) return <Fragment key={i}>{parte}</Fragment>;
        const referencia = parte.toUpperCase();
        return (
          <button
            key={i}
            type="button"
            className="group/vinculo mx-0.5 inline-flex cursor-pointer items-center gap-1 rounded-md border border-borda bg-fundo-suave px-1.5 py-px align-baseline text-xs font-medium tabular-nums transition-colors hover:border-[color-mix(in_oklab,var(--primaria)_45%,transparent)] hover:bg-[color-mix(in_oklab,var(--primaria)_14%,transparent)] hover:text-tinta focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--primaria)]"
            title={`Consultar ${referencia}`}
            onClick={(e) => {
              e.stopPropagation();
              void consultar(referencia);
            }}
            onDoubleClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
          >
            {referencia}
            <IconeAbrir width={11} height={11} aria-hidden="true" className="-mr-0.5 w-0 opacity-0 transition-all group-hover/vinculo:w-[11px] group-hover/vinculo:opacity-70 group-focus-visible/vinculo:w-[11px] group-focus-visible/vinculo:opacity-70" />
          </button>
        );
      })}
    </>
  );
}
