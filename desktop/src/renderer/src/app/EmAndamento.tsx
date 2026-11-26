import { useState } from "react";
import { IconeDoModulo } from "@/app/iconesDeModulo";
import { moduloDaRota } from "@/app/modulos";
import { tituloDaAba, type Aba } from "@/app/navegacao";
import { Popover } from "@/shared/ui/Popover";
import { IconeFechar } from "@/shared/ui/icones";

interface Props {
  abas: Aba[];
  ativaId: string;
  ativar(id: string): void;
  fechar(id: string): Promise<boolean>;
}

/**
 * Telas deixadas de lado enquanto a pessoa faz outra coisa (uma venda pela metade, um cadastro aberto). Substitui a barra de abas:
 * só aparece quando há alguma, como um contador discreto (só o número; o nome vai na dica) no menu do topo; clicar mostra a lista para voltar a uma ou descartá-la.
 * A primeira aba (a tela do módulo atual) não conta: ela é o próprio menu.
 */
export function EmAndamento({ abas, ativaId, ativar, fechar }: Props) {
  const [aberto, setAberto] = useState(false);
  const pendentes = abas.slice(1).filter((a) => a.id !== ativaId);
  if (pendentes.length === 0) return null;
  const rotulo = `${pendentes.length} ${pendentes.length === 1 ? "tela em andamento" : "telas em andamento"}`;

  return (
    <Popover
      aberto={aberto}
      aoFechar={() => setAberto(false)}
      titulo="Em andamento"
      gatilho={
        <button
          type="button"
          aria-expanded={aberto}
          aria-label={`Em andamento: ${pendentes.length}`}
          title={rotulo}
          className="inline-flex size-9 items-center justify-center rounded-full font-medium hover:bg-realce"
          onClick={() => setAberto((a) => !a)}
        >
          <span aria-hidden="true" className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-primaria text-xs text-primaria-texto">
            {pendentes.length}
          </span>
        </button>
      }
    >
      <ul className="flex flex-col gap-1">
        {pendentes.map((aba) => {
          const modulo = moduloDaRota(aba.rota);
          const titulo = tituloDaAba(aba);
          return (
            <li key={aba.id} data-modulo={modulo?.id} className="flex items-center gap-1">
              <button
                type="button"
                className="flex min-h-10 min-w-0 flex-1 items-center gap-2 rounded-padrao px-2 text-left text-sm hover:bg-realce"
                onClick={() => {
                  setAberto(false);
                  ativar(aba.id);
                }}
              >
                <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-lg bg-primaria text-primaria-texto [&_svg]:size-4">
                  <IconeDoModulo id={modulo?.id ?? "inicio"} />
                </span>
                <span className="truncate">{titulo}</span>
              </button>
              <button
                type="button"
                aria-label={`Fechar ${titulo}`}
                title="Fechar"
                className="inline-flex size-8 shrink-0 items-center justify-center rounded-padrao text-suave hover:bg-realce hover:text-texto"
                onClick={() => void fechar(aba.id)}
              >
                <IconeFechar />
              </button>
            </li>
          );
        })}
      </ul>
    </Popover>
  );
}
