import { Fragment } from "react";
import { useNavegacaoOpcional } from "@/app/navegacao";
import { pedirBusca } from "@/shared/lib/buscaPedida";
import { Vinculo } from "@/shared/ui/Vinculo";

/** Onde se consulta cada documento, pelo prefixo da referência: a rota da tela e a chave da lista dela. */
const CONSULTAS: Record<string, { rota: string; lista: string; modulo: string }> = {
  VEN: { rota: "vendas/vendas", lista: "vendas", modulo: "vendas" },
  ENC: { rota: "encomendas/encomendas", lista: "encomendas", modulo: "encomendas" },
  FIC: { rota: "fichas/fichas", lista: "fichas", modulo: "fichas" },
  CMP: { rota: "compras/compras", lista: "compras", modulo: "compras" },
  CR: { rota: "financeiro/contas-a-receber", lista: "contas-a-receber", modulo: "financeiro" },
  CP: { rota: "financeiro/contas-a-pagar", lista: "contas-a-pagar", modulo: "financeiro" },
};

// O nome do tipo antes da referência ("Venda VEN-000111", "Cancelamento da venda VEN-000111"): o prefixo já diz qual é.
const TIPO_ANTES = /(?:\bd[ao]\s+)?\b(?:venda|compra|encomenda|ficha)\s+(?=(?:VEN|CMP|ENC|FIC)-\d)/gi;
const REFERENCIA = /\b((?:VEN|ENC|FIC|CMP|CR|CP)-\d+(?:\/\d+)?)\b/i;

/** Um texto com referências de documentos: mostra só o número de cada um, que abre a consulta dele já filtrada. */
export function TextoComVinculos({ texto }: { texto: string }) {
  // Opcional: a exportação da lista desenha a célula fora do app, e precisa do texto dela.
  const navegacao = useNavegacaoOpcional();

  async function consultar(referencia: string) {
    const consulta = CONSULTAS[referencia.split("-")[0]!]!;
    if (await navegacao?.abrir(consulta.rota)) pedirBusca(consulta.lista, referencia);
  }

  // O split com grupo de captura intercala: texto, referência, texto...
  const partes = texto.replace(TIPO_ANTES, "").split(new RegExp(REFERENCIA, "gi"));

  return (
    <>
      {partes.map((parte, i) => {
        if (i % 2 === 0) return <Fragment key={i}>{parte}</Fragment>;
        const referencia = parte.toUpperCase();
        return (
          <Vinculo key={i} className="mx-0.5" modulo={CONSULTAS[referencia.split("-")[0]!]!.modulo} titulo={`Consultar ${referencia}`} aoClicar={() => void consultar(referencia)}>
            {referencia}
          </Vinculo>
        );
      })}
    </>
  );
}
