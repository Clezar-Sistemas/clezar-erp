import { useRef } from "react";
import { useController, type Control } from "react-hook-form";
import { useSomenteLeitura } from "@/shared/form/contexto";
import { Button } from "@/shared/ui/button";

/** A cor da empresa; vazio é a cor padrão do sistema. */
export function CampoDeCor<T extends { cor: string }>({ controle }: { controle: Control<T> }) {
  const { field } = useController({ control: controle as unknown as Control<{ cor: string }>, name: "cor" });
  const somenteLeitura = useSomenteLeitura();
  const seletor = useRef<HTMLInputElement>(null);

  return (
    <div className="flex items-center gap-4">
      {/* Sem cor escolhida, a amostra mostra a padrão. */}
      <span aria-hidden="true" data-modulo="inicio" className="size-16 shrink-0 rounded-xl border border-borda bg-primaria" style={field.value ? { backgroundColor: field.value } : undefined} />
      <div className="flex flex-col gap-2">
        <p className="text-sm">Cor da empresa: a luz atrás do vidro na tela de Início. {field.value ? "" : "Usando a cor padrão."}</p>
        {!somenteLeitura && (
          <div className="flex gap-2">
            <Button variante="contorno" tamanho="pequeno" onClick={() => seletor.current?.click()}>
              Escolher cor
            </Button>
            {field.value && (
              <Button variante="fantasma" tamanho="pequeno" onClick={() => field.onChange("")}>
                Usar a padrão
              </Button>
            )}
          </div>
        )}
        {/* Fora da vista, mas desenhado: o seletor do sistema abre junto dele. */}
        <input ref={seletor} type="color" aria-label="Cor da empresa" tabIndex={-1} className="sr-only" value={field.value} onChange={(e) => field.onChange(e.target.value)} />
      </div>
    </div>
  );
}
