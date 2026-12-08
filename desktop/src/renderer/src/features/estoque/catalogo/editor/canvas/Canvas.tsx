import { useEffect, useMemo, useRef, useState, type PointerEvent as EventoDePonteiro } from "react";
import { celulas, Elementos, estiloDaCaixa } from "../../Desenho";
import { caminhoSvg } from "../../formas";
import { resolverCor, type Contexto, type Elemento } from "../../modelo";
import { CARTAO, nomeDoElemento, tamanhoDaSuperficie } from "../documento";
import { envelope } from "../geometria";
import { AREA, type Editor } from "../useEditor";
import { AZUL, Selecao, type Marcado } from "./Selecao";
import { MARGEM, useGestos, type Gestos } from "./useGestos";
import { PX_POR_MM, type Zoom } from "./useZoom";

interface Props {
  editor: Editor;
  zoom: Zoom;
  contexto: Contexto;
  grudando: boolean;
  margens: boolean;
  aoMenu: (x: number, y: number) => void;
  aoSoltarArquivo: (arquivo: File | undefined) => void;
  /** Para os atalhos Enter e Esc alcançarem o traçado em andamento. */
  gestosRef: { current: Gestos | null };
  aoFocar: () => void;
}

/** A área de criação: a folha (ou o cartão) com zoom e arrasto, e por cima dela a camada que recebe o mouse. */
export function Canvas({ editor, zoom, contexto, grudando, margens, aoMenu, aoSoltarArquivo, gestosRef, aoFocar }: Props) {
  const { documento, superficie, elementos, selecao, ferramenta } = editor;
  const folha = useRef<HTMLDivElement>(null);
  const tamanho = tamanhoDaSuperficie(documento, superficie);
  const pagina = documento.paginas.find((p) => p.id === superficie);
  const area = pagina?.tipo === "produtos" ? pagina.area : undefined;
  const gestos = useGestos({ editor, zoom: zoom.zoom, folha, area, grudando });
  gestosRef.current = gestos;
  const [editando, setEditando] = useState<string | null>(null);
  const [espaco, setEspaco] = useState(false);
  const arrastandoFolha = ferramenta === "mao" || espaco;

  // Segurar espaço vira a mão, como nos editores de desenho.
  useEffect(() => {
    const mudar = (e: KeyboardEvent) => {
      if (e.code !== "Space" || (e.target as HTMLElement).closest?.("input, textarea, select, button")) return;
      if (!zoom.area.current?.closest("[hidden]")) {
        e.preventDefault();
        setEspaco(e.type === "keydown");
      }
    };
    const largar = () => setEspaco(false);
    window.addEventListener("keydown", mudar);
    window.addEventListener("keyup", mudar);
    window.addEventListener("blur", largar);
    return () => {
      window.removeEventListener("keydown", mudar);
      window.removeEventListener("keyup", mudar);
      window.removeEventListener("blur", largar);
    };
  }, [zoom.area]);

  useEffect(() => setEditando(null), [superficie]);

  function arrastarFolha(ev: EventoDePonteiro) {
    ev.preventDefault();
    ev.stopPropagation();
    let [x, y] = [ev.clientX, ev.clientY];
    const mover = (m: PointerEvent) => {
      zoom.mover(m.clientX - x, m.clientY - y);
      [x, y] = [m.clientX, m.clientY];
    };
    const soltar = () => {
      window.removeEventListener("pointermove", mover);
      window.removeEventListener("pointerup", soltar);
    };
    window.addEventListener("pointermove", mover);
    window.addEventListener("pointerup", soltar);
  }

  const grade = area ? celulas(area, documento.cartao) : null;
  const produtos = contexto.secao?.produtos ?? [];
  const contextos = useMemo(() => (contexto.secao?.produtos ?? []).map((produto) => ({ ...contexto, produto })), [contexto]);
  const abaixo = useMemo(() => (area ? elementos.filter((e) => !e.sobreCartoes) : elementos), [area, elementos]);
  const acima = useMemo(() => (area ? elementos.filter((e) => e.sobreCartoes) : []), [area, elementos]);

  const marcados: Marcado[] = selecao.includes(AREA) && area ? [{ ...area, id: AREA }] : editor.selecionados.filter((e) => !e.oculto && e.id !== editando);
  const quadro = marcados.length > 0 ? envelope(marcados) : null;
  const emEdicao = elementos.find((e) => e.id === editando);
  const fio = `${1 / zoom.zoom}px`;
  const fundo = superficie === CARTAO ? "#ffffff" : (resolverCor(pagina?.fundo, contexto) ?? "#ffffff");

  const alvo = (e: Elemento) =>
    e.oculto || e.bloqueado ? null : (
      <div
        key={e.id}
        role="button"
        tabIndex={-1}
        data-elemento={e.id}
        aria-label={nomeDoElemento(e)}
        aria-pressed={selecao.includes(e.id)}
        onPointerDown={(ev) => gestos.arrastar(ev, e.id)}
        onDoubleClick={() => {
          editor.selecionar([e.id]);
          if (e.tipo === "texto" || e.tipo === "botao") setEditando(e.id);
        }}
        className={ferramenta === "selecionar" ? "hover:outline hover:outline-[#2563eb]/50" : undefined}
        style={{ ...estiloDaCaixa({ ...e, opacidade: undefined }), cursor: ferramenta === "selecionar" ? "move" : undefined, outlineWidth: fio }}
      />
    );

  return (
    <div
      ref={zoom.area}
      data-area-de-trabalho
      onPointerDownCapture={(ev) => {
        if (!(ev.target as HTMLElement).closest("textarea")) aoFocar();
        if (ev.button === 1 || (ev.button === 0 && arrastandoFolha)) arrastarFolha(ev);
      }}
      onPointerDown={(ev) => gestos.naFolha(ev)}
      onDoubleClick={() => gestos.terminarDesenho(false)}
      onContextMenu={(ev) => {
        ev.preventDefault();
        const id = (ev.target as HTMLElement).closest<HTMLElement>("[data-elemento]")?.dataset.elemento;
        if (id && !selecao.includes(id)) editor.selecionarComGrupo(id);
        aoMenu(ev.clientX, ev.clientY);
      }}
      onDragOver={(ev) => ev.preventDefault()}
      onDrop={(ev) => {
        ev.preventDefault();
        aoSoltarArquivo([...ev.dataTransfer.files].find((f) => f.type.startsWith("image/")));
      }}
      className="relative h-full min-h-0 min-w-0 flex-1 touch-none select-none overflow-hidden rounded-3xl border border-borda bg-fundo"
      style={{ cursor: arrastandoFolha ? "grab" : ferramenta === "selecionar" ? "default" : "crosshair" }}
    >
      <div
        ref={folha}
        data-prancheta
        className="absolute shadow-[0_12px_40px_-12px_rgb(0_0_0/0.35)]"
        style={{ left: zoom.x, top: zoom.y, width: `${tamanho.largura}mm`, height: `${tamanho.altura}mm`, transform: `scale(${zoom.zoom})`, transformOrigin: "top left", background: fundo }}
      >
        <div style={{ position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none" }}>
          <Elementos elementos={abaixo} contexto={contexto} />
          {grade &&
            grade.posicoes.map((p, i) => (
              <div key={i} style={{ position: "absolute", left: `${p.x}mm`, top: `${p.y}mm`, width: `${documento.cartao.largura}mm`, height: `${documento.cartao.altura}mm`, transform: `scale(${grade.escala})`, transformOrigin: "top left" }}>
                <Elementos elementos={documento.cartao.elementos} contexto={contextos[i % Math.max(1, produtos.length)] ?? contexto} />
              </div>
            ))}
          <Elementos elementos={acima} contexto={contexto} />
        </div>

        {margens && superficie !== CARTAO && <div style={{ position: "absolute", inset: `${MARGEM}mm`, border: `${fio} dashed rgb(37 99 235 / 0.25)`, pointerEvents: "none" }} />}

        {/* Por cima do desenho, uma camada transparente que recebe o mouse; a ordem é a das camadas. */}
        {abaixo.map(alvo)}
        {area && (
          <div
            role="button"
            tabIndex={-1}
            aria-label="Área dos cartões"
            aria-pressed={selecao.includes(AREA)}
            onPointerDown={(ev) => gestos.arrastar(ev, AREA)}
            onDoubleClick={() => editor.abrir(CARTAO)}
            title="Duplo clique para editar o cartão do produto"
            style={{ ...estiloDaCaixa(area), cursor: ferramenta === "selecionar" ? "move" : undefined, border: `${fio} dashed ${AZUL}` }}
          />
        )}
        {acima.map(alvo)}

        <Selecao marcados={marcados} zoom={zoom.zoom} gestos={gestos} semAlcas={ferramenta !== "selecionar"} />

        {emEdicao && (
          <textarea
            autoFocus
            aria-label="Texto no lugar"
            value={emEdicao.texto ?? ""}
            onChange={(ev) => editor.mudar([emEdicao.id], { texto: ev.target.value }, `texto-${emEdicao.id}`)}
            // Entra com tudo marcado: digitar já substitui.
            onFocus={(ev) => ev.target.select()}
            onBlur={() => setEditando(null)}
            onPointerDown={(ev) => ev.stopPropagation()}
            onKeyDown={(ev) => {
              if (ev.key !== "Escape") return;
              ev.stopPropagation();
              setEditando(null);
              aoFocar();
            }}
            style={{
              ...estiloDaCaixa({ ...emEdicao, opacidade: undefined }),
              resize: "none",
              border: "none",
              padding: 0,
              margin: 0,
              outline: `${fio} solid ${AZUL}`,
              background: resolverCor(emEdicao.fundo, contexto) ?? "#ffffff",
              color: resolverCor(emEdicao.cor, contexto) ?? "#232733",
              fontFamily: emEdicao.fonte,
              fontSize: `${emEdicao.tamanho ?? 11}pt`,
              fontWeight: emEdicao.negrito ? 700 : 400,
              fontStyle: emEdicao.italico ? "italic" : "normal",
              textAlign: emEdicao.tipo === "botao" ? "center" : (emEdicao.alinhamento ?? "left"),
              lineHeight: emEdicao.entrelinha ?? 1.25,
              userSelect: "text",
            }}
          />
        )}

        <svg viewBox={`0 0 ${tamanho.largura} ${tamanho.altura}`} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", overflow: "visible", pointerEvents: "none" }}>
          {gestos.guias.verticais.map((x) => (
            <line key={`v${x}`} x1={x} x2={x} y1={0} y2={tamanho.altura} stroke="#ec4899" vectorEffect="non-scaling-stroke" />
          ))}
          {gestos.guias.horizontais.map((y) => (
            <line key={`h${y}`} y1={y} y2={y} x1={0} x2={tamanho.largura} stroke="#ec4899" vectorEffect="non-scaling-stroke" />
          ))}
          {gestos.laco && <rect x={gestos.laco.x} y={gestos.laco.y} width={gestos.laco.largura} height={gestos.laco.altura} fill="rgb(37 99 235 / 0.08)" stroke={AZUL} vectorEffect="non-scaling-stroke" />}
          {gestos.rascunho?.caixa && <rect x={gestos.rascunho.caixa.x} y={gestos.rascunho.caixa.y} width={gestos.rascunho.caixa.largura} height={gestos.rascunho.caixa.altura} fill="rgb(37 99 235 / 0.08)" stroke={AZUL} vectorEffect="non-scaling-stroke" />}
          {gestos.rascunho?.pontos && <path d={caminhoSvg(gestos.rascunho.pontos)} fill="none" stroke={AZUL} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />}
          {ferramenta === "caneta" && gestos.rascunho?.pontos?.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={4 / (zoom.zoom * PX_POR_MM)} fill="#ffffff" stroke={AZUL} vectorEffect="non-scaling-stroke" />)}
        </svg>
      </div>

      {gestos.medida && quadro && (
        <span className="pointer-events-none absolute -translate-x-1/2 whitespace-pre rounded-full bg-texto px-2.5 py-1 text-xs font-medium text-fundo shadow-md" style={{ left: zoom.x + (quadro.x + quadro.largura / 2) * PX_POR_MM * zoom.zoom, top: zoom.y + (quadro.y + quadro.altura) * PX_POR_MM * zoom.zoom + 10 }}>
          {gestos.medida}
        </span>
      )}
      {ferramenta === "caneta" && (
        <span className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-texto px-3 py-1.5 text-xs text-fundo">Clique para pôr pontos · Enter ou duplo clique termina · clique no primeiro ponto fecha · Esc cancela</span>
      )}
    </div>
  );
}
