import { useState, type CSSProperties, type PointerEvent as EventoDePonteiro } from "react";
import { celulas, Elementos, estiloDaCaixa } from "../Desenho";
import { resolverCor, type Contexto, type Documento, type Elemento, type ProdutoDoCatalogo } from "../modelo";
import { CARTAO, elementosDe, tamanhoDaSuperficie } from "./documento";
import { anguloDoPonteiro, arredondar, grudar, linhasDeApoio, redimensionar, type Alca, type Caixa, type Guias } from "./geometria";

export const PX_POR_MM = 96 / 25.4;

/** A área dos cartões se arrasta como um elemento, com este id. */
export const AREA = "area";

const ALCAS: (Alca & { nome: string; cursor: string })[] = [
  { h: -1, v: -1, nome: "canto superior esquerdo", cursor: "nwse-resize" },
  { h: 0, v: -1, nome: "borda de cima", cursor: "ns-resize" },
  { h: 1, v: -1, nome: "canto superior direito", cursor: "nesw-resize" },
  { h: 1, v: 0, nome: "borda direita", cursor: "ew-resize" },
  { h: 1, v: 1, nome: "canto inferior direito", cursor: "nwse-resize" },
  { h: 0, v: 1, nome: "borda de baixo", cursor: "ns-resize" },
  { h: -1, v: 1, nome: "canto inferior esquerdo", cursor: "nesw-resize" },
  { h: -1, v: 0, nome: "borda esquerda", cursor: "ew-resize" },
];

const SEM_GUIAS: Guias = { verticais: [], horizontais: [] };

const ROTULOS: Record<Elemento["tipo"], string> = { texto: "Texto", forma: "Forma", imagem: "Imagem", botao: "Botão", selos: "Selos", tamanhos: "Tamanhos", indice: "Índice" };

export const rotuloDoElemento = (e: Elemento) => (e.texto ? `${ROTULOS[e.tipo]}: ${e.texto.slice(0, 30)}` : ROTULOS[e.tipo]);

interface Props {
  documento: Documento;
  superficie: string;
  contexto: Contexto;
  /** Os produtos que preenchem a prévia dos cartões. */
  produtos: ProdutoDoCatalogo[];
  selecao: string[];
  zoom: number;
  aoSelecionar: (ids: string[]) => void;
  /** `grupo` junta os movimentos de um mesmo arraste num passo só de desfazer. */
  aoMudarCaixas: (caixas: Record<string, Caixa>, grupo: string) => void;
  /** Chamado ao clicar, para o editor ficar com o foco do teclado. */
  aoFocar: () => void;
}

let arrastes = 0;

export function Prancheta({ documento, superficie, contexto, produtos, selecao, zoom, aoSelecionar, aoMudarCaixas, aoFocar }: Props) {
  const [guias, setGuias] = useState<Guias>(SEM_GUIAS);
  const tamanho = tamanhoDaSuperficie(documento, superficie);
  const elementos = elementosDe(documento, superficie);
  const pagina = documento.paginas.find((p) => p.id === superficie);
  const area = pagina?.tipo === "produtos" ? pagina.area : undefined;
  const grade = area ? celulas(area, documento.cartao) : null;
  const porPixel = 1 / (PX_POR_MM * zoom);

  const caixaDe = (id: string): Caixa | undefined => (id === AREA ? area : elementos.find((e) => e.id === id));

  /** Acompanha o ponteiro até soltar, mesmo que ele saia da prancheta. */
  function acompanhar(mover: (dx: number, dy: number, ev: PointerEvent) => void, inicio: { clientX: number; clientY: number }) {
    const aoMover = (ev: PointerEvent) => mover((ev.clientX - inicio.clientX) * porPixel, (ev.clientY - inicio.clientY) * porPixel, ev);
    const aoSoltar = () => {
      window.removeEventListener("pointermove", aoMover);
      window.removeEventListener("pointerup", aoSoltar);
      setGuias(SEM_GUIAS);
    };
    window.addEventListener("pointermove", aoMover);
    window.addEventListener("pointerup", aoSoltar);
  }

  function arrastar(ev: EventoDePonteiro, id: string) {
    if (ev.button !== 0) return;
    ev.stopPropagation();
    ev.preventDefault();
    aoFocar();
    if (ev.shiftKey && id !== AREA) {
      aoSelecionar(selecao.includes(id) ? selecao.filter((i) => i !== id) : [...selecao.filter((i) => i !== AREA), id]);
      return;
    }
    const juntos = selecao.includes(id) ? selecao : [id];
    aoSelecionar(juntos);
    const originais = juntos.flatMap((i) => {
      const caixa = caixaDe(i);
      return caixa ? [[i, caixa] as const] : [];
    });
    const guia = linhasDeApoio(tamanho, elementos.filter((e) => !juntos.includes(e.id)));
    const principal = caixaDe(id)!;
    const grupo = `arrastar-${++arrastes}`;
    acompanhar((dx, dy, mover) => {
      if (dx === 0 && dy === 0) return;
      // Alt solta das guias, para posicionar livremente.
      const ajuste = mover.altKey ? { dx, dy, mostrar: SEM_GUIAS } : grudar(principal, dx, dy, guia, 6 * porPixel);
      setGuias(ajuste.mostrar);
      aoMudarCaixas(Object.fromEntries(originais.map(([i, c]) => [i, { ...c, x: arredondar(c.x + ajuste.dx), y: arredondar(c.y + ajuste.dy) }])), grupo);
    }, ev);
  }

  function puxar(ev: EventoDePonteiro, id: string, alca: Alca) {
    ev.stopPropagation();
    ev.preventDefault();
    const original = caixaDe(id)!;
    const grupo = `puxar-${++arrastes}`;
    acompanhar((dx, dy) => aoMudarCaixas({ [id]: redimensionar(original, alca, dx, dy) }, grupo), ev);
  }

  function girar(ev: EventoDePonteiro, id: string) {
    ev.stopPropagation();
    ev.preventDefault();
    const original = caixaDe(id)!;
    const folha = (ev.currentTarget.closest("[data-prancheta]") as HTMLElement).getBoundingClientRect();
    const centro = { x: original.x + original.largura / 2, y: original.y + original.altura / 2 };
    const grupo = `girar-${++arrastes}`;
    acompanhar((_dx, _dy, mover) => {
      const ponto = { x: (mover.clientX - folha.left) * porPixel, y: (mover.clientY - folha.top) * porPixel };
      aoMudarCaixas({ [id]: { ...original, rotacao: anguloDoPonteiro(centro, ponto) } }, grupo);
    }, ev);
  }

  const lado = `${9 / zoom}px`;
  const fio = `${1 / zoom}px`;

  function alvo(id: string, caixa: Caixa, rotulo: string, extra?: CSSProperties) {
    const marcado = selecao.includes(id);
    return (
      <div
        key={id}
        role="button"
        tabIndex={-1}
        aria-label={rotulo}
        aria-pressed={marcado}
        onPointerDown={(ev) => arrastar(ev, id)}
        style={{ ...estiloDaCaixa(caixa), cursor: "move", outline: marcado ? `${fio} solid #2563eb` : undefined, ...extra }}
      >
        {marcado && selecao.length === 1 && (
          <>
            {ALCAS.map((a) => (
              <span
                key={a.nome}
                aria-label={`Redimensionar pela ${a.nome}`}
                onPointerDown={(ev) => puxar(ev, id, a)}
                style={{ position: "absolute", left: `${(a.h + 1) * 50}%`, top: `${(a.v + 1) * 50}%`, width: lado, height: lado, translate: "-50% -50%", background: "#fff", border: `${fio} solid #2563eb`, cursor: a.cursor }}
              />
            ))}
            {id !== AREA && (
              <span aria-label="Girar" onPointerDown={(ev) => girar(ev, id)} style={{ position: "absolute", left: "50%", top: `-${24 / zoom}px`, width: lado, height: lado, translate: "-50% -50%", background: "#2563eb", borderRadius: "50%", cursor: "grab" }} />
            )}
          </>
        )}
      </div>
    );
  }

  const fundo = superficie === CARTAO ? "#ffffff" : (resolverCor(pagina?.fundo, contexto) ?? "#ffffff");

  return (
    <div style={{ width: tamanho.largura * PX_POR_MM * zoom, height: tamanho.altura * PX_POR_MM * zoom, margin: "0 auto" }}>
      <div
        data-prancheta
        onPointerDown={() => {
          aoFocar();
          aoSelecionar([]);
        }}
        className="shadow-lg"
        style={{ position: "relative", width: `${tamanho.largura}mm`, height: `${tamanho.altura}mm`, transform: `scale(${zoom})`, transformOrigin: "top left", background: fundo, userSelect: "none" }}
      >
        <div style={{ position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none" }}>
          <Elementos elementos={elementos} contexto={contexto} />
          {grade &&
            grade.posicoes.map((p, i) => {
              const produto = produtos[i % Math.max(1, produtos.length)];
              return (
                <div key={i} style={{ position: "absolute", left: `${p.x}mm`, top: `${p.y}mm`, width: `${documento.cartao.largura}mm`, height: `${documento.cartao.altura}mm`, transform: `scale(${grade.escala})`, transformOrigin: "top left" }}>
                  <Elementos elementos={documento.cartao.elementos} contexto={{ ...contexto, produto }} />
                </div>
              );
            })}
        </div>

        {/* Por cima do desenho, uma camada transparente que recebe o mouse; a ordem é a das camadas. */}
        {area && alvo(AREA, area, "Área dos cartões", { border: `${fio} dashed #2563eb` })}
        {elementos.map((e) => alvo(e.id, e, rotuloDoElemento(e)))}

        {guias.verticais.map((x) => (
          <span key={`v${x}`} style={{ position: "absolute", left: `${x}mm`, top: 0, bottom: 0, width: fio, background: "#ec4899", pointerEvents: "none" }} />
        ))}
        {guias.horizontais.map((y) => (
          <span key={`h${y}`} style={{ position: "absolute", top: `${y}mm`, left: 0, right: 0, height: fio, background: "#ec4899", pointerEvents: "none" }} />
        ))}
      </div>
    </div>
  );
}
