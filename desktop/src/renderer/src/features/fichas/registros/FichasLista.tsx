import { useCallback, useMemo, useRef, useState } from "react";
import { DataGrid, type AcaoDaGrid } from "@/shared/grid/DataGrid";
import type { ColunaGrid, PaginaGrid, ParamsGrid } from "@/shared/grid/logica";
import { Selo, type TomDoSelo } from "@/shared/ui/selo";
import { IconeAbrir } from "@/shared/ui/icones";
import { formatarCentavos } from "@/shared/inputs/dinheiro";
import { formatarData } from "@/shared/lib/formatos";
import { useAoMudar } from "@/shared/lib/mudancas";
import { useNavegacao } from "@/app/navegacao";
import { carregarFichas, carregarTotaisDeFichas, type FichaResumo, type StatusDaFicha, type TotaisDeFichas } from "./api";
import { DetalheDaFicha } from "./DetalheDaFicha";
import { TotaisDasFichas } from "./TotaisDasFichas";
import { RAIZ_DAS_FICHAS, rotuloDoStatus, STATUS_DA_FICHA } from "./valores";

const TOM_DO_STATUS: Record<StatusDaFicha, TomDoSelo> = { Aberta: "neutro", Parcial: "alerta", Finalizada: "sucesso", Cancelada: "neutro" };

const emReais = (valor: number | string) => formatarCentavos(Math.round(Number(valor) * 100));

const SITUACOES = [{ valor: "atrasada", rotulo: "Atrasadas", tom: "perigo" as const }];

const COLUNAS: ColunaGrid<FichaResumo>[] = [
  { id: "numero", titulo: "Número", celula: (f) => f.referencia, larguraPadrao: 120, ordenavel: true },
  { id: "envio", titulo: "Envio", celula: (f) => formatarData(f.dataDeEnvio), larguraPadrao: 120, ordenavel: true, filtro: { tipo: "periodo" } },
  { id: "revendedor", titulo: "Revendedor", celula: (f) => f.revendedor, larguraPadrao: 240, ordenavel: true },
  { id: "prazo", titulo: "Prazo de acerto", celula: (f) => (f.prazoDeAcerto ? formatarData(f.prazoDeAcerto) : "—"), larguraPadrao: 140, ordenavel: true, filtro: { tipo: "periodo" } },
  { id: "emPoder", titulo: "Com o revendedor", celula: (f) => `${Number(f.emPoder)} de ${Number(f.enviadas)}`, larguraPadrao: 150, alinharDireita: true },
  { id: "valor", titulo: "Valor no atacado", celula: (f) => emReais(f.valorEmPoder), larguraPadrao: 150, alinharDireita: true },
  {
    id: "status",
    titulo: "Situação",
    celula: (f) => (f.atrasada ? <Selo tom="perigo">Atrasada</Selo> : <Selo tom={TOM_DO_STATUS[f.status]}>{rotuloDoStatus(f.status)}</Selo>),
    larguraPadrao: 130,
    ordenavel: true,
    filtro: { tipo: "selecao", opcoes: STATUS_DA_FICHA, emPilulas: true },
  },
  // Só filtra: "atrasada" já aparece na coluna acima. O servidor calcula pelo prazo.
  { id: "situacao", titulo: "Prazo", celula: (f) => (f.atrasada ? "Vencido" : "No prazo"), larguraPadrao: 110, visivelPadrao: false, filtro: { tipo: "alternancia", opcoes: SITUACOES } },
];

/** A lista de fichas: busca por revendedor e pelo número (FIC-000001), filtros por período, prazo e situação, totais, consulta, acerto e cancelamento. */
export function FichasLista() {
  const recarregar = useRef<(() => void) | null>(null);
  const { abrir } = useNavegacao();
  const [aberta, setAberta] = useState<string | null>(null);
  const aoMudarAsFichas = useCallback(() => recarregar.current?.(), []);
  // Enviar na aba "Nova ficha" atualiza esta lista.
  useAoMudar(RAIZ_DAS_FICHAS, aoMudarAsFichas);

  const [totais, setTotais] = useState<TotaisDeFichas | null>(null);
  // Cada vez que a lista carrega (busca, filtro, acerto...), os totais vêm junto, com a mesma busca e os mesmos filtros.
  const carregar = useCallback(async (params: ParamsGrid, sinal: AbortSignal): Promise<PaginaGrid<FichaResumo>> => {
    const [pagina, novosTotais] = await Promise.all([carregarFichas(params), carregarTotaisDeFichas(params, sinal).catch(() => null)]);
    if (!sinal.aborted) setTotais(novosTotais);
    return pagina;
  }, []);

  const acoes = useMemo(
    () =>
      (ficha: FichaResumo): AcaoDaGrid[] => [
        { id: "abrir", rotulo: `Abrir ${ficha.referencia}`, rotuloDoMenu: "Abrir", icone: <IconeAbrir />, aoClicar: () => setAberta(ficha.id) },
      ],
    [],
  );

  return (
    <>
      <h1 className="sr-only">Fichas</h1>
      <div className="flex h-full min-h-0 flex-col">
        <TotaisDasFichas totais={totais} />
        <div className="min-h-0 flex-1">
          <DataGrid<FichaResumo>
            chave="fichas"
            titulo="Fichas"
            colunas={COLUNAS}
            carregar={carregar}
            idDaLinha={(f) => f.id}
            aoAbrir={(f) => setAberta(f.id)}
            acoes={acoes}
            novo={{ rotulo: "Nova ficha", aoClicar: () => void abrir("fichas/fichas/nova") }}
            recarregarRef={recarregar}
            mensagemVazia="Nenhuma ficha enviada ainda. Use o botão + para enviar."
          />
        </div>
      </div>
      <DetalheDaFicha fichaId={aberta} aoFechar={() => setAberta(null)} aoMudar={() => recarregar.current?.()} />
    </>
  );
}
