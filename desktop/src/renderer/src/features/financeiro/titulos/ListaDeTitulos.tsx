import { useCallback, useMemo, useRef, useState } from "react";
import { DataGrid, type AcaoDaGrid } from "@/shared/grid/DataGrid";
import type { ColunaGrid, PaginaGrid, ParamsGrid } from "@/shared/grid/logica";
import { Selo, type TomDoSelo } from "@/shared/ui/selo";
import { IconeAbrir, IconeConfirmar, IconeLixeira, IconeReceber } from "@/shared/ui/icones";
import { useNavegacao } from "@/app/navegacao";
import { Button } from "@/shared/ui/button";
import { TextoComVinculos } from "@/app/TextoComVinculos";
import { useConfirmar } from "@/shared/ui/Confirmacao";
import { useNotificar } from "@/shared/ui/Toasts";
import { formatarData } from "@/shared/lib/formatos";
import { useAoMudar } from "@/shared/lib/mudancas";
import {
  cancelarTitulo,
  carregarContasAPagar,
  carregarContasAReceber,
  type ContaAPagar,
  type ContaAReceber,
  type LadoDoTitulo,
  type StatusDoTitulo,
  type TotaisDeTitulos,
  carregarTotais,
} from "./api";
import { TotaisDosTitulos } from "./TotaisDosTitulos";
import { BaixarTitulo } from "./BaixarTitulo";
import { SubstituirTitulos } from "./SubstituirTitulos";
import { useCategoriasDaNatureza } from "./useCategoriasDaNatureza";
import { podeBaixar, podeCancelar, RAIZ_DO_TITULO, reais, rotuloDoStatus, STATUS_DO_TITULO, textoDaParcela, type TituloNaTela } from "./valores";

type Titulo = ContaAReceber | ContaAPagar;

const TOM_DO_STATUS: Record<StatusDoTitulo, TomDoSelo> = { Aberto: "neutro", Parcial: "alerta", Quitado: "sucesso", Cancelado: "neutro", Substituido: "neutro" };

const SITUACOES = [
  { valor: "atrasado", rotulo: "Atrasados", tom: "perigo" as const },
  { valor: "a-vencer", rotulo: "A vencer" },
];

/** O texto de cada lado: o que a tela chama de "baixa" e de "pessoa". */
const TEXTOS = {
  receber: { nome: "Contas a receber", novo: "Nova conta a receber", pessoa: "Cliente ou revendedor", baixar: "Receber", vazio: "Nenhuma conta a receber ainda. Use o botão + para lançar." },
  pagar: { nome: "Contas a pagar", novo: "Nova conta a pagar", pessoa: "Fornecedor", baixar: "Pagar", vazio: "Nenhuma conta a pagar ainda. Use o botão + para lançar." },
} as const;

/** A coluna da pessoa: no receber, o cliente ou revendedor; no pagar, o fornecedor (pode não ter). */
function colunaDaPessoa(lado: LadoDoTitulo): ColunaGrid<Titulo> {
  if (lado === "receber") return { id: "pessoa", titulo: "Cliente ou revendedor", celula: (t) => (t as ContaAReceber).pessoa, larguraPadrao: 220, ordenavel: true };
  return { id: "fornecedor", titulo: TEXTOS.pagar.pessoa, celula: (t) => (t as ContaAPagar).fornecedor ?? "—", larguraPadrao: 220, ordenavel: true };
}

function colunasDeTitulo(lado: LadoDoTitulo, categorias: { valor: string; rotulo: string }[]): ColunaGrid<Titulo>[] {
  return [
    { id: "numero", titulo: "Número", celula: (t) => t.referencia, larguraPadrao: 110, ordenavel: true },
    colunaDaPessoa(lado),
    { id: "meio", titulo: "Meio de pagamento", celula: (t) => t.meioDePagamento ?? "—", larguraPadrao: 180 },
    // Quem de fato paga: a operadora, no cartão; senão, a própria pessoa.
    ...(lado === "receber" ? [{ id: "pagador", titulo: "Pagador", celula: (t: Titulo) => ((t as ContaAReceber).pagador === (t as ContaAReceber).pessoa ? "—" : (t as ContaAReceber).pagador), larguraPadrao: 180, ordenavel: true } satisfies ColunaGrid<Titulo>] : []),
    { id: "descricao", titulo: "Descrição", celula: (t) => <TextoComVinculos texto={t.descricao} />, larguraPadrao: 240, ordenavel: true },
    { id: "parcela", titulo: "Parcela", celula: (t) => textoDaParcela(t), larguraPadrao: 90, alinharDireita: true },
    { id: "vencimento", titulo: "Vencimento", celula: (t) => formatarData(t.vencimento), larguraPadrao: 130, ordenavel: true, filtro: { tipo: "periodo" } },
    { id: "valor", titulo: "Valor", celula: (t) => reais(t.valor), larguraPadrao: 130, ordenavel: true, alinharDireita: true },
    // No dinheiro entregue a mais, o pago é o que o título recebeu mais o troco devolvido.
    ...(lado === "receber"
      ? ([
          { id: "pago", titulo: "Pago", celula: (t: Titulo) => reais(Number(t.valorBaixado) + Number((t as ContaAReceber).troco ?? 0)), larguraPadrao: 120, alinharDireita: true },
          { id: "troco", titulo: "Troco", celula: (t: Titulo) => (Number((t as ContaAReceber).troco) > 0 ? reais((t as ContaAReceber).troco!) : "—"), larguraPadrao: 110, alinharDireita: true },
        ] satisfies ColunaGrid<Titulo>[])
      : []),
    { id: "saldo", titulo: "Saldo", celula: (t) => reais(t.saldo), larguraPadrao: 130, ordenavel: true, alinharDireita: true },
    {
      id: "status",
      titulo: "Situação",
      celula: (t) =>
        t.atrasado ? <Selo tom="perigo">Atrasado</Selo> : <Selo tom={TOM_DO_STATUS[t.status]}>{rotuloDoStatus(t.status)}</Selo>,
      larguraPadrao: 130,
      ordenavel: true,
      filtro: { tipo: "selecao", opcoes: STATUS_DO_TITULO, emPilulas: true },
    },
    // A troca por outros títulos (a venda no cartão antecipada, a renegociação): de onde o título saiu e para onde foi.
    ...(lado === "receber"
      ? [
          {
            id: "substituicao",
            titulo: "Substituição",
            celula: (t: Titulo) => {
              const r = t as ContaAReceber;
              return r.substituicaoReferencia ? `Trocado em ${r.substituicaoReferencia}` : r.substituicaoDeOrigemReferencia ? `Veio de ${r.substituicaoDeOrigemReferencia}` : "—";
            },
            larguraPadrao: 190,
          } satisfies ColunaGrid<Titulo>,
        ]
      : []),
    // Só filtra: "atrasado" já aparece na coluna acima. O servidor calcula pelo vencimento.
    { id: "situacao", titulo: "Prazo", celula: (t) => (t.atrasado ? "Vencido" : "No prazo"), larguraPadrao: 110, visivelPadrao: false, filtro: { tipo: "alternancia", opcoes: SITUACOES } },
    { id: "categoriaId", titulo: "Categoria", celula: (t) => t.categoria ?? "—", larguraPadrao: 200, visivelPadrao: false, filtro: { tipo: "selecao", opcoes: categorias } },
  ];
}

/**
 * A lista de títulos de um lado (a receber ou a pagar): filtros por situação, período e categoria, lançamento (parcelado, se for o caso),
 * baixa e cancelamento. As duas telas só diferem no lado; o resto é o mesmo.
 */
export function ListaDeTitulos({ lado, daVenda }: { lado: LadoDoTitulo; /** Só os títulos desta venda ("Rastrear títulos"). */ daVenda?: { id: string; referencia: string } }) {
  const textos = TEXTOS[lado];
  const notificar = useNotificar();
  const confirmar = useConfirmar();
  const { abrir, navegar } = useNavegacao();
  const recarregar = useRef<(() => void) | null>(null);
  const [baixando, setBaixando] = useState<Titulo | null>(null);
  const [substituindo, setSubstituindo] = useState<ContaAReceber[] | null>(null);
  const limparSelecao = useRef<(() => void) | null>(null);
  const aoMudarOsTitulos = useCallback(() => recarregar.current?.(), []);
  // Lançar numa aba "Novo ..." (ou em outra tela) atualiza esta lista.
  useAoMudar(RAIZ_DO_TITULO[lado], aoMudarOsTitulos);
  const categorias = useCategoriasDaNatureza(lado);
  const colunas = useMemo(() => colunasDeTitulo(lado, categorias.filtro), [lado, categorias.filtro]);
  const carregarLista = lado === "receber" ? carregarContasAReceber : carregarContasAPagar;
  const [totais, setTotais] = useState<TotaisDeTitulos | null>(null);
  // Cada vez que a lista carrega (busca, filtro, baixa...), os totais vêm junto, com a mesma busca e os mesmos filtros.
  const vendaId = daVenda?.id;
  const carregar = useCallback(
    async (pedidos: ParamsGrid, sinal: AbortSignal): Promise<PaginaGrid<Titulo>> => {
      const params = vendaId ? { ...pedidos, filtros: { ...pedidos.filtros, vendaId } } : pedidos;
      const [pagina, novosTotais] = await Promise.all([carregarLista(params), carregarTotais(lado, params, sinal).catch(() => null)]);
      if (!sinal.aborted) setTotais(novosTotais);
      return pagina;
    },
    [lado, carregarLista, vendaId],
  );

  async function cancelar(titulo: Titulo) {
    const ok = await confirmar({
      titulo: "Cancelar o título?",
      mensagem: `${titulo.referencia} · ${titulo.descricao} (${reais(titulo.valor)}) deixa de valer. Só dá para cancelar o que ainda não recebeu baixa.`,
      confirmar: "Cancelar título",
      cancelar: "Voltar",
      perigo: true,
    });
    if (!ok) return;
    const resultado = await cancelarTitulo(lado, titulo.id);
    if (resultado.ok) {
      notificar({ tipo: "sucesso", texto: "Título cancelado." });
      recarregar.current?.();
    } else {
      notificar({ tipo: "erro", texto: resultado.erro ?? "Não foi possível cancelar o título." });
    }
  }

  function acoes(titulo: Titulo): AcaoDaGrid[] {
    // O título que nasceu de uma compra leva de volta a ela (a rota é só um texto: o financeiro não importa de Compras).
    const origemDaCompra = lado === "pagar" && titulo.origemTipo === "Compra" && titulo.origemId ? titulo.origemId : null;
    return [
      ...(origemDaCompra
        ? [{ id: "compra", secundaria: true, rotulo: `Abrir a compra de ${titulo.referencia}`, rotuloDoMenu: "Abrir a compra", icone: <IconeAbrir />, aoClicar: () => void abrir(`compras/compras/${origemDaCompra}`) } satisfies AcaoDaGrid]
        : []),
      {
        id: "baixar",
        rotulo: `${textos.baixar} ${titulo.referencia}`,
        rotuloDoMenu: textos.baixar,
        icone: <IconeConfirmar />,
        tom: "sucesso",
        indisponivelPorque: podeBaixar(titulo as TituloNaTela) ? undefined : "O título já está quitado ou cancelado.",
        aoClicar: () => setBaixando(titulo),
      },
      {
        id: "cancelar",
        secundaria: true,
        rotulo: `Cancelar ${titulo.referencia}`,
        rotuloDoMenu: "Cancelar título",
        icone: <IconeLixeira />,
        tom: "perigo",
       
        indisponivelPorque: podeCancelar(titulo as TituloNaTela) ? undefined : "Só dá para cancelar o título aberto, sem nenhuma baixa.",
        aoClicar: () => void cancelar(titulo),
      },
    ];
  }

  return (
    <>
      <h1 className="sr-only">{textos.nome}</h1>
      <DataGrid<Titulo>
        chave={lado === "receber" ? "contas-a-receber" : "contas-a-pagar"}
        titulo={textos.nome}
        colunas={colunas}
        carregar={carregar}
        idDaLinha={(t) => t.id}
        acoes={(t) => acoes(t)}
        novo={{ rotulo: textos.novo, aoClicar: () => void abrir(`financeiro/contas-a-${lado}/novo`) }}
        selecao={
          lado === "receber"
            ? {
                rotulo: (t) => t.referencia,
                acoes: [
                  {
                    id: "substituir",
                    rotulo: "Substituir por outros",
                    icone: <IconeReceber />,
                    aoClicar: (linhas, limpar) => {
                      const invalidos = linhas.filter((t) => !podeBaixar(t as TituloNaTela));
                      if (invalidos.length > 0) {
                        notificar({ tipo: "aviso", texto: "Só se substitui título aberto ou parcial.\nDesmarque os quitados, cancelados e já substituídos." });
                        return;
                      }
                      limparSelecao.current = limpar;
                      setSubstituindo(linhas as ContaAReceber[]);
                    },
                  },
                ],
              }
            : undefined
        }
        estatisticas={
          <>
            {daVenda && (
              <p className="flex flex-wrap items-center gap-3 text-sm">
                Mostrando só os títulos da {daVenda.referencia}.
                <Button type="button" variante="contorno" onClick={() => void navegar(`financeiro/contas-a-${lado}`)}>
                  Ver todos
                </Button>
              </p>
            )}
            <TotaisDosTitulos totais={totais} lado={lado} />
          </>
        }
        recarregarRef={recarregar}
        mensagemVazia={textos.vazio}
      />
      <SubstituirTitulos titulos={substituindo} aoFechar={() => setSubstituindo(null)} aoSubstituido={() => {
          recarregar.current?.();
          limparSelecao.current?.();
        }} />
      <BaixarTitulo lado={lado} titulo={baixando} aoFechar={() => setBaixando(null)} aoBaixado={() => recarregar.current?.()} />
    </>
  );
}

export const ContasAReceberLista = ({ daVenda }: { daVenda?: { id: string; referencia: string } }) => <ListaDeTitulos lado="receber" daVenda={daVenda} />;
export const ContasAPagarLista = () => <ListaDeTitulos lado="pagar" />;
