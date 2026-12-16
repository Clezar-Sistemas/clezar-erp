import { useCallback } from "react";
import { useNavegacao } from "@/app/navegacao";
import { DetalheDaEncomenda } from "@/features/encomendas/registros/DetalheDaEncomenda";
import { carregarEncomendas, type EncomendaResumo } from "@/features/encomendas/registros/api";
import { RAIZ_DAS_ENCOMENDAS, rotuloDoStatus as statusDaEncomenda } from "@/features/encomendas/registros/valores";
import { DetalheDaFicha } from "@/features/fichas/registros/DetalheDaFicha";
import { carregarFichas, type FichaResumo } from "@/features/fichas/registros/api";
import { carregarContasAReceber, type ContaAReceber } from "@/features/financeiro/titulos/api";
import { RAIZ_DO_TITULO, rotuloDoStatus as statusDoTitulo, textoDaParcela } from "@/features/financeiro/titulos/valores";
import { RAIZ_DAS_FICHAS, rotuloDoStatus as statusDaFicha } from "@/features/fichas/registros/valores";
import { DetalheDaVenda } from "@/features/vendas/registros/DetalheDaVenda";
import { carregarVendas, type VendaResumo } from "@/features/vendas/registros/api";
import { RAIZ_DAS_VENDAS, rotuloDoStatus as statusDaVenda } from "@/features/vendas/registros/valores";
import { formatarCentavos } from "@/shared/inputs/dinheiro";
import type { ParamsGrid } from "@/shared/grid/logica";
import { pedirBusca } from "@/shared/lib/buscaPedida";
import { formatarData } from "@/shared/lib/formatos";
import { Selo, type TomDoSelo } from "@/shared/ui/selo";
import { LIMITE_NO_PAINEL, ListaDoContato } from "./ListaDoContato";

const emReais = (valor: number | string) => formatarCentavos(Math.round(Number(valor) * 100));

const doContato = (filtros: Record<string, string>, coluna: string): ParamsGrid => ({
  busca: "",
  pagina: 1,
  tamanho: LIMITE_NO_PAINEL,
  ordenar: [{ coluna, direcao: "desc" }],
  filtros,
});

function Linha({ referencia, selo, tom, detalhe, valor }: { referencia: string; selo: string; tom: TomDoSelo; detalhe: string; valor: string }) {
  return (
    <>
      <span className="flex items-center justify-between gap-2">
        <span className="font-medium">{referencia}</span>
        <Selo tom={tom}>{selo}</Selo>
      </span>
      <span className="flex items-baseline justify-between gap-2 text-suave">
        <span className="truncate">{detalhe}</span>
        <span className="shrink-0 font-medium tabular-nums text-texto">{valor}</span>
      </span>
    </>
  );
}

/** As vendas do contato, como cliente e como revendedor. */
export function VendasDoContato({ clienteId, revendedorId }: { clienteId: string | null; revendedorId: string | null }) {
  const carregar = useCallback(async () => {
    const filtros = [
      ...(clienteId ? [{ clienteId } as Record<string, string>] : []),
      ...(revendedorId ? [{ revendedorId } as Record<string, string>] : []),
    ];
    const paginas = await Promise.all(filtros.map((f) => carregarVendas(doContato(f, "data"))));
    const itens = paginas.flatMap((p) => p.itens).sort((a, b) => b.data.localeCompare(a.data));
    return { itens: itens.slice(0, LIMITE_NO_PAINEL), total: paginas.reduce((soma, p) => soma + p.total, 0) };
  }, [clienteId, revendedorId]);

  return (
    <ListaDoContato<VendaResumo>
      carregar={carregar}
      raiz={RAIZ_DAS_VENDAS}
      vazio="Nenhuma venda registrada."
      linha={(v) => (
        <Linha referencia={v.referencia} selo={statusDaVenda(v.status)} tom={v.status === "Gerada" ? "sucesso" : "neutro"} detalhe={`${formatarData(v.data)} · ${v.pecas} peça(s)`} valor={emReais(v.total)} />
      )}
      detalhe={(id, aoFechar, aoMudar) => <DetalheDaVenda vendaId={id} aoFechar={aoFechar} aoCancelada={aoMudar} />}
    />
  );
}

export function EncomendasDoContato({ clienteId }: { clienteId: string }) {
  const carregar = useCallback(() => carregarEncomendas(doContato({ clienteId }, "pedido")), [clienteId]);

  return (
    <ListaDoContato<EncomendaResumo>
      carregar={carregar}
      raiz={RAIZ_DAS_ENCOMENDAS}
      vazio="Nenhuma encomenda registrada."
      linha={(e) => (
        <Linha
          referencia={e.referencia}
          selo={e.prazo === "Atrasada" ? "Atrasada" : statusDaEncomenda(e.status)}
          tom={e.prazo === "Atrasada" ? "perigo" : e.status === "Cancelada" ? "neutro" : e.status === "Entregue" || e.status === "Pronta" ? "sucesso" : "destaque"}
          detalhe={`Para ${formatarData(e.previsaoDeEntrega)} · ${e.fabricadas}/${e.pedidas} fabricadas`}
          valor={emReais(e.total)}
        />
      )}
      detalhe={(id, aoFechar, aoMudar) => <DetalheDaEncomenda encomendaId={id} aoFechar={aoFechar} aoMudar={aoMudar} />}
    />
  );
}

export function FichasDoContato({ revendedorId }: { revendedorId: string }) {
  const carregar = useCallback(() => carregarFichas(doContato({ revendedorId }, "envio")), [revendedorId]);

  return (
    <ListaDoContato<FichaResumo>
      carregar={carregar}
      raiz={RAIZ_DAS_FICHAS}
      vazio="Nenhuma ficha registrada."
      linha={(f) => (
        <Linha
          referencia={f.referencia}
          selo={f.atrasada ? "Atrasada" : statusDaFicha(f.status)}
          tom={f.atrasada ? "perigo" : f.status === "Cancelada" ? "neutro" : f.status === "Finalizada" ? "sucesso" : "destaque"}
          detalhe={`Enviada em ${formatarData(f.dataDeEnvio)} · ${f.emPoder} em poder`}
          valor={emReais(f.valorEmPoder)}
        />
      )}
      detalhe={(id, aoFechar, aoMudar) => <DetalheDaFicha fichaId={id} aoFechar={aoFechar} aoMudar={aoMudar} />}
    />
  );
}

/** As contas a receber do cliente. O título não tem diálogo de consulta: o clique abre a lista do financeiro já filtrada nele. */
export function TitulosDoContato({ clienteId }: { clienteId: string }) {
  const { abrir } = useNavegacao();
  const carregar = useCallback(() => carregarContasAReceber(doContato({ clienteId }, "vencimento")), [clienteId]);

  return (
    <ListaDoContato<ContaAReceber>
      carregar={carregar}
      raiz={RAIZ_DO_TITULO.receber}
      vazio="Nenhum título registrado."
      linha={(t) => (
        <Linha
          referencia={t.referencia}
          selo={t.atrasado ? "Atrasado" : statusDoTitulo(t.status)}
          tom={t.atrasado ? "perigo" : t.status === "Quitado" ? "sucesso" : t.status === "Parcial" ? "alerta" : "neutro"}
          detalhe={[`Vence em ${formatarData(t.vencimento)}`, ...(Number(t.totalDeParcelas) > 1 ? [`parcela ${textoDaParcela(t)}`] : []), ...(t.status === "Parcial" ? [`falta ${emReais(t.saldo)}`] : [])].join(" · ")}
          valor={emReais(t.valor)}
        />
      )}
      aoEscolher={(t) => void abrir(RAIZ_DO_TITULO.receber).then((abriu) => abriu && pedirBusca("contas-a-receber", t.referencia))}
    />
  );
}
