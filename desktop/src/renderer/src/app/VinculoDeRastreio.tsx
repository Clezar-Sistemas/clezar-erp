import type { ReactNode } from "react";
import { useNavegacaoOpcional } from "@/app/navegacao";
import { pedirBusca } from "@/shared/lib/buscaPedida";
import { Vinculo } from "@/shared/ui/Vinculo";

/** Para onde um valor de lista leva: a tela, a chave da lista dela (para buscar o documento) e a cor. */
const DESTINOS = {
  vendas: { rota: "vendas/vendas", lista: "vendas", modulo: "vendas", nome: "Vendas" },
  aReceber: { rota: "financeiro/contas-a-receber", lista: "contas-a-receber", modulo: "financeiro", nome: "Títulos a receber" },
  aPagar: { rota: "financeiro/contas-a-pagar", lista: "contas-a-pagar", modulo: "financeiro", nome: "Títulos a pagar" },
  estoque: { rota: "estoque/movimentacoes", lista: "movimentacoes-de-estoque", modulo: "estoque", nome: "Movimentações de estoque" },
};

/** Um valor de lista (total, peças, entregues) que rastreia o documento da linha. */
export function VinculoDeRastreio({ destino, referencia, children }: { destino: keyof typeof DESTINOS; referencia: string; children: ReactNode }) {
  // Opcional: a exportação da lista desenha a célula fora do app, e precisa do texto dela.
  const navegacao = useNavegacaoOpcional();
  const { rota, lista, modulo, nome } = DESTINOS[destino];

  return (
    <Vinculo
      modulo={modulo}
      titulo={`${nome} de ${referencia}`}
      aoClicar={() =>
        void navegacao?.abrir(rota).then((abriu) => {
          if (abriu) pedirBusca(lista, referencia);
        })
      }
    >
      {children}
    </Vinculo>
  );
}
