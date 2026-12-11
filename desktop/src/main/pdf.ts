import type { ResultadoDoPdf } from "@comum/tipos";

export interface DependenciasDoPdf {
  /** Pergunta onde salvar; nulo quando a pessoa desiste. */
  escolherDestino(nomeSugerido: string): Promise<string | null>;
  imprimir(): Promise<Uint8Array>;
  gravar(caminho: string, conteudo: Uint8Array): Promise<void>;
  mostrar(caminho: string): void;
}

/** Um nome de arquivo seguro: sem separadores nem caracteres que o Windows recusa. */
export function nomeDoArquivo(nome: string): string {
  const limpo = nome.replace(/[<>:"/\\|?*\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
  return `${limpo || "catalogo"}.pdf`;
}

/** Salva em PDF o que a janela imprime (ADR 0020). */
export async function salvarPdf(nomeSugerido: string, deps: DependenciasDoPdf): Promise<ResultadoDoPdf> {
  const destino = await deps.escolherDestino(nomeDoArquivo(nomeSugerido));
  if (!destino) return { ok: false, cancelado: true };
  try {
    await deps.gravar(destino, await deps.imprimir());
  } catch {
    return { ok: false, erro: "Não foi possível salvar o PDF. Confira se o arquivo não está aberto em outro programa." };
  }
  deps.mostrar(destino);
  return { ok: true };
}

/** O que a janela de impressão do sistema respondeu; desistir não é erro. */
export function resultadoDaImpressao(ok: boolean, motivo: string): ResultadoDoPdf {
  if (ok) return { ok: true };
  return /cancel/i.test(motivo) ? { ok: false, cancelado: true } : { ok: false, erro: "Não foi possível imprimir. Confira a impressora." };
}
