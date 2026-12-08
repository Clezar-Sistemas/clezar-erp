import type { KeyboardEvent } from "react";
import type { Editor, Ferramenta } from "./useEditor";

/** A letra de cada ferramenta. */
export const ATALHO_DA_FERRAMENTA: Record<Ferramenta, string> = { selecionar: "V", mao: "H", texto: "T", retangulo: "R", circulo: "O", poligono: "Y", estrela: "S", linha: "L", seta: "A", lapis: "B", caneta: "P" };

export interface AcoesDosAtalhos {
  salvar: () => void;
  aproximar: (fator: number) => void;
  ajustar: () => void;
  tamanhoReal: () => void;
  /** Enter e Esc durante o desenho com a caneta. Devolve verdadeiro se havia desenho em andamento. */
  terminarDesenho: (cancelar: boolean) => boolean;
}

/** Os atalhos do editor. Num campo de texto as teclas são dele (menos salvar). */
export function tratarAtalho(e: KeyboardEvent, editor: Editor, acoes: AcoesDosAtalhos) {
  const mod = e.metaKey || e.ctrlKey;
  const tecla = e.key.toLowerCase();
  if (mod && tecla === "s") {
    e.preventDefault();
    acoes.salvar();
    return;
  }
  if ((e.target as HTMLElement).closest("input, textarea, select, [role=menu], [role=dialog]")) return;

  const passo = e.shiftKey ? 10 : 1;
  const setas: Record<string, [number, number]> = { arrowleft: [-passo, 0], arrowright: [passo, 0], arrowup: [0, -passo], arrowdown: [0, passo] };

  if (mod) {
    const comandos: Record<string, () => void> = {
      z: e.shiftKey ? editor.refazer : editor.desfazer,
      y: editor.refazer,
      c: editor.copiar,
      x: () => {
        editor.copiar();
        editor.excluir();
      },
      v: editor.colar,
      d: editor.duplicar,
      a: editor.selecionarTudo,
      g: e.shiftKey ? editor.desagrupar : editor.agrupar,
      "]": () => editor.reordenar(e.altKey ? "frente" : "avancar"),
      "[": () => editor.reordenar(e.altKey ? "fundo" : "recuar"),
      "=": () => acoes.aproximar(1.2),
      "+": () => acoes.aproximar(1.2),
      "-": () => acoes.aproximar(1 / 1.2),
      "0": acoes.ajustar,
      "1": acoes.tamanhoReal,
    };
    if (!comandos[tecla]) return;
    comandos[tecla]();
  } else if (tecla === "delete" || tecla === "backspace") editor.excluir();
  else if (tecla === "enter") {
    if (!acoes.terminarDesenho(false)) return;
  } else if (tecla === "escape") {
    if (!acoes.terminarDesenho(true)) {
      editor.selecionar([]);
      editor.setFerramenta("selecionar");
    }
  } else if (setas[tecla]) {
    if (editor.livres.length === 0) return;
    editor.empurrar(...setas[tecla]);
  } else {
    const ferramenta = (Object.keys(ATALHO_DA_FERRAMENTA) as Ferramenta[]).find((f) => ATALHO_DA_FERRAMENTA[f].toLowerCase() === tecla);
    if (!ferramenta || e.altKey) return;
    editor.setFerramenta(ferramenta);
  }
  e.preventDefault();
}
