import { useEffect, useRef, type FocusEvent } from "react";

/** Onde se digita. Caixas de marcar, anexos e campos travados não contam como "primeiro campo". */
const CAMPOS = [
  'input:not([type="hidden"], [type="file"], [type="checkbox"], [type="radio"], [readonly], [disabled])',
  "textarea:not([readonly], [disabled])",
  "select:not([disabled])",
].join(", ");

/**
 * Abre o formulário já no primeiro campo, para a pessoa sair digitando. O foco dado pela tela não conta como visita: sair
 * dele sem ter escrito nada (para cancelar, por exemplo) não dispara a validação. Devolve as props da área dos campos.
 */
export function useFocoNoPrimeiroCampo(ativo: boolean) {
  const area = useRef<HTMLDivElement>(null);
  const dado = useRef<{ campo: HTMLInputElement; valor: string } | null>(null);

  useEffect(() => {
    if (!ativo) return;
    // Um quadro depois: a moldura leva o foco ao conteúdo a cada troca de tela, e isso precisa acontecer antes.
    const quadro = requestAnimationFrame(() => {
      // Quem já está num campo à vista não tem o foco tirado dali.
      const atual = document.activeElement;
      if (atual?.matches("input, textarea, select") && !atual.closest("[hidden]")) return;
      const campo = [...(area.current?.querySelectorAll<HTMLInputElement>(CAMPOS) ?? [])].find((c) => !c.closest("[hidden], [inert]"));
      campo?.focus();
      // Na lista suspensa o sair do campo também a fecha, então ali nada é interceptado.
      if (campo && campo.getAttribute("role") !== "combobox" && document.activeElement === campo) dado.current = { campo, valor: campo.value };
    });
    return () => cancelAnimationFrame(quadro);
  }, [ativo]);

  function onBlurCapture(e: FocusEvent) {
    if (e.target !== dado.current?.campo) return;
    if (dado.current.campo.value === dado.current.valor) e.stopPropagation();
    dado.current = null;
  }

  return { ref: area, onBlurCapture };
}
