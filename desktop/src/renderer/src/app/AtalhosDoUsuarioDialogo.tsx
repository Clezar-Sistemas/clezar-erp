import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { combinacaoDoEvento, rotuloDeTeclas, useAtalhosDoUsuario } from "@/app/atalhos";
import { CATALOGO, GRUPOS_DE_ATALHO, IDS_DE_ATALHO, padraoDe, type IdDeAtalho } from "@/app/atalhos-catalogo";
import { Button } from "@/shared/ui/button";
import { Dialogo } from "@/shared/ui/Dialogo";
import { useNotificarSeHouver } from "@/shared/ui/Toasts";
import { cn } from "@/shared/lib/utils";

/**
 * Os atalhos de teclado do app: o que cada um faz e a combinação em uso. Clicar na combinação e apertar as teclas novas troca;
 * a escolha fica guardada no servidor, para o Mac e para o Windows separadamente.
 */
export function AtalhosDoUsuarioDialogo({ aoFechar }: { aoFechar: () => void }) {
  const atalhos = useAtalhosDoUsuario();
  const notificar = useNotificarSeHouver();
  const [gravando, setGravando] = useState<IdDeAtalho | null>(null);

  useEffect(() => {
    if (!gravando || !atalhos) return;
    function aoTeclar(evento: KeyboardEvent) {
      // Enquanto grava, a tecla é só da gravação: nenhum atalho do app dispara e o Esc não fecha o diálogo.
      evento.preventDefault();
      evento.stopImmediatePropagation();
      if (evento.key === "Escape") return setGravando(null);
      const combinacao = combinacaoDoEvento(evento, atalhos!.mac);
      if (!combinacao) {
        if (!["Control", "Shift", "Alt", "Meta"].includes(evento.key)) notificar({ tipo: "aviso", texto: "Essa tecla não pode ser um atalho." });
        return;
      }
      const emUso = IDS_DE_ATALHO.find((id) => id !== gravando && atalhos!.teclasDe(id) === combinacao);
      if (emUso) {
        notificar({ tipo: "aviso", texto: `${rotuloDeTeclas(combinacao, atalhos!.mac)} já é usado em “${CATALOGO[emUso].descricao}”. Troque aquele primeiro.` });
        return;
      }
      atalhos!.definir(gravando!, combinacao);
      setGravando(null);
    }
    window.addEventListener("keydown", aoTeclar, true);
    return () => window.removeEventListener("keydown", aoTeclar, true);
  }, [gravando, atalhos, notificar]);

  if (!atalhos) return null;
  const { mac, teclasDe, trocas } = atalhos;

  return createPortal(
    <Dialogo aberto aoFechar={aoFechar} titulo="Atalhos de teclado" largura="max-w-2xl">
      <p className="text-sm text-suave">
        Clique na combinação e aperte as teclas novas para trocar. Vale para a sua conta, {mac ? "neste Mac" : "no Windows"}; no outro sistema os atalhos são separados.
      </p>
      <div className="mt-4 flex max-h-[60vh] flex-col gap-5 overflow-auto pr-1">
        {GRUPOS_DE_ATALHO.map((grupo) => (
          <section key={grupo} aria-label={grupo}>
            <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-suave">{grupo}</h3>
            <ul className="flex flex-col">
              {IDS_DE_ATALHO.filter((id) => CATALOGO[id].grupo === grupo).map((id) => {
                const trocado = id in trocas;
                const aGravar = gravando === id;
                return (
                  <li key={id} className="flex items-center justify-between gap-4 border-t border-borda py-2.5 first:border-t-0">
                    <span className="text-sm">{CATALOGO[id].descricao}</span>
                    <span className="flex shrink-0 items-center gap-2">
                      {trocado && !aGravar && (
                        <button type="button" className="cursor-pointer text-xs text-suave underline hover:text-texto" onClick={() => atalhos.definir(id, null)} title={`Voltar para ${rotuloDeTeclas(padraoDe(id, mac), mac)}`}>
                          Padrão
                        </button>
                      )}
                      <button
                        type="button"
                        aria-label={`${CATALOGO[id].descricao}: ${aGravar ? "aperte as teclas novas" : rotuloDeTeclas(teclasDe(id), mac)}. Clique para trocar`}
                        className={cn(
                          "min-w-24 cursor-pointer rounded-lg border px-3 py-1.5 text-center font-mono text-xs transition-colors",
                          aGravar ? "border-primaria bg-realce text-primaria" : "border-borda-forte bg-campo hover:border-primaria",
                        )}
                        onClick={() => setGravando(aGravar ? null : id)}
                      >
                        {aGravar ? "Aperte as teclas…" : rotuloDeTeclas(teclasDe(id), mac)}
                      </button>
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
      <div className="mt-5 flex justify-between gap-3">
        <Button variante="fantasma" motivoDesabilitado={Object.keys(trocas).length === 0 ? "Nenhum atalho foi trocado." : undefined} onClick={atalhos.restaurarTudo}>
          Restaurar padrões
        </Button>
        <Button onClick={aoFechar}>Pronto</Button>
      </div>
    </Dialogo>,
    document.body,
  );
}
