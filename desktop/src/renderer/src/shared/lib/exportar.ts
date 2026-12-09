import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";

/** O texto que uma célula mostra, para ir à planilha. Célula que não dá para desenhar fora da tela sai vazia. */
export function textoDaCelula(celula: ReactNode): string {
  if (celula === null || celula === undefined || typeof celula === "boolean") return "";
  if (typeof celula === "string" || typeof celula === "number") return String(celula);
  try {
    const caixa = document.createElement("template");
    caixa.innerHTML = renderToStaticMarkup(celula);
    const textos: string[] = [];
    const percorrer = (no: Node) => {
      if (no.nodeType === Node.TEXT_NODE) textos.push(no.textContent ?? "");
      else no.childNodes.forEach(percorrer);
    };
    percorrer(caixa.content);
    return textos.join(" ").replace(/\s+/g, " ").trim();
  } catch {
    return "";
  }
}

/** Texto começando com sinal de fórmula ganha um apóstrofo, para a planilha não executar o que veio de um cadastro. Número negativo fica como está. */
const semFormula = (valor: string) => (/^[=+@\t\r]|^-(?![\d\sR])/.test(valor) ? `'${valor}` : valor);

/** CSV como o Excel em português abre: ponto e vírgula, aspas dobradas e a marca de UTF-8 no começo. */
export function montarCsv(linhas: readonly (readonly string[])[]): string {
  return "\uFEFF" + linhas.map((linha) => linha.map((v) => `"${semFormula(v).replace(/"/g, '""')}"`).join(";")).join("\r\n");
}

export function baixarCsv(nome: string, linhas: readonly (readonly string[])[]): void {
  const url = URL.createObjectURL(new Blob([montarCsv(linhas)], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${nome.replace(/[<>:"/\\|?*]+/g, " ").trim() || "lista"}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}
