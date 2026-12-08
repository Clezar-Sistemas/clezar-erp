import { estiloDaCaixa } from "../../Desenho";
import { envelope, type Alca, type Caixa } from "../geometria";
import type { Gestos } from "./useGestos";

/** Azul de seleção: fica sobre a folha (que é sempre clara), não sobre o tema do aplicativo. */
export const AZUL = "#2563eb";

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

export type Marcado = Caixa & { id: string; bloqueado?: boolean; tipo?: string };

/** Os contornos do que está selecionado e as alças. Os tamanhos são divididos pelo zoom: na tela ficam sempre iguais. */
export function Selecao({ marcados, zoom, gestos, semAlcas }: { marcados: Marcado[]; zoom: number; gestos: Gestos; semAlcas: boolean }) {
  if (marcados.length === 0) return null;
  const px = (v: number) => `${v / zoom}px`;
  const livres = marcados.filter((m) => !m.bloqueado);
  const quadro: Caixa | undefined = livres.length === 1 ? livres[0] : livres.length > 1 ? envelope(livres) : undefined;
  const sozinho = livres.length === 1 ? livres[0] : undefined;
  // Linha só se alonga pelas pontas.
  const alcas = sozinho?.tipo === "linha" ? ALCAS.filter((a) => a.v === 0) : ALCAS;
  const gira = livres.some((m) => m.id !== "area");

  return (
    <>
      {marcados.map((m) => (
        <div key={m.id} data-contorno style={{ ...estiloDaCaixa({ ...m, opacidade: undefined }), outline: `${px(1.5)} ${m.bloqueado ? "dashed" : "solid"} ${AZUL}`, pointerEvents: "none" }} />
      ))}
      {quadro && !semAlcas && (
        <div style={{ ...estiloDaCaixa({ ...quadro, opacidade: undefined }), pointerEvents: "none", outline: livres.length > 1 ? `${px(1)} dashed ${AZUL}` : undefined }}>
          {alcas.map((a) => (
            <span
              key={a.nome}
              aria-label={`Redimensionar pela ${a.nome}`}
              onPointerDown={(ev) => gestos.puxar(ev, a)}
              style={{ position: "absolute", left: `${(a.h + 1) * 50}%`, top: `${(a.v + 1) * 50}%`, width: px(20), height: px(20), translate: "-50% -50%", cursor: a.cursor, pointerEvents: "auto", display: "grid", placeItems: "center" }}
            >
              <span style={{ width: px(11), height: px(11), boxSizing: "border-box", background: "#ffffff", border: `${px(1.5)} solid ${AZUL}`, borderRadius: px(3), boxShadow: `0 ${px(1)} ${px(3)} rgb(0 0 0 / 0.25)` }} />
            </span>
          ))}
          {gira && (
            <span aria-label="Girar" onPointerDown={gestos.girar} style={{ position: "absolute", left: "50%", top: px(-28), width: px(22), height: px(22), translate: "-50% -50%", cursor: "grab", pointerEvents: "auto", display: "grid", placeItems: "center" }}>
              <span style={{ width: px(12), height: px(12), background: AZUL, border: `${px(2)} solid #ffffff`, borderRadius: "50%", boxShadow: `0 ${px(1)} ${px(3)} rgb(0 0 0 / 0.25)` }} />
            </span>
          )}
        </div>
      )}
    </>
  );
}
