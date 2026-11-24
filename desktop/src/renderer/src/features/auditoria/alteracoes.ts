export interface Mudanca {
  campo: string;
  antes?: string;
  depois?: string;
}

const texto = (v: unknown): string => (v === null || v === undefined ? "—" : typeof v === "object" ? JSON.stringify(v) : String(v));

/**
 * Lê o JSON gravado no log: criado e excluído trazem os valores (campo → valor); alterado traz campo → { antes, depois }.
 * Um JSON que não segue esse formato vira lista vazia (a tela mostra o texto cru).
 */
export function lerAlteracoes(json: string, acao: string): Mudanca[] | null {
  let dados: unknown;
  try {
    dados = JSON.parse(json);
  } catch {
    return null;
  }
  if (!dados || typeof dados !== "object" || Array.isArray(dados)) return null;

  return Object.entries(dados as Record<string, unknown>).map(([campo, valor]) => {
    if (acao === "Alterado" && valor && typeof valor === "object" && "depois" in valor) {
      const { antes, depois } = valor as { antes?: unknown; depois?: unknown };
      return { campo, antes: texto(antes), depois: texto(depois) };
    }
    return acao === "Excluido" ? { campo, antes: texto(valor) } : { campo, depois: texto(valor) };
  });
}
