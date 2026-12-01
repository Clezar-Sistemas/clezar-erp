import { useRef } from "react";
import { useController, type Control } from "react-hook-form";
import { useSomenteLeitura } from "@/shared/form/contexto";
import { paraBase64, reduzirLogo } from "@/shared/lib/imagem";
import { Button } from "@/shared/ui/button";
import { useNotificar } from "@/shared/ui/Toasts";

/** O valor é o endereço da logo atual, um "data:" quando se escolheu outra, ou vazio quando não há (ou foi removida). */
export function CampoDeLogo<T extends { logo: string }>({ controle }: { controle: Control<T> }) {
  const { field } = useController({ control: controle as unknown as Control<{ logo: string }>, name: "logo" });
  const somenteLeitura = useSomenteLeitura();
  const arquivo = useRef<HTMLInputElement>(null);
  const notificar = useNotificar();

  async function escolher(escolhido: File | undefined) {
    if (!escolhido) return;
    try {
      field.onChange(`data:image/png;base64,${await paraBase64(await reduzirLogo(escolhido))}`);
    } catch {
      notificar({ tipo: "erro", texto: "Não foi possível abrir essa imagem." });
    }
  }

  return (
    <div className="flex items-center gap-4">
      <span className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-borda bg-fundo-suave text-xs text-suave">
        {field.value ? <img src={field.value} alt="Logo da empresa" className="size-full object-contain" /> : "Sem logo"}
      </span>
      <div className="flex flex-col gap-2">
        <p className="text-sm">Logo: aparece no Início da barra lateral. Prefira uma imagem quadrada.</p>
        {!somenteLeitura && (
          <div className="flex gap-2">
            <Button variante="contorno" tamanho="pequeno" onClick={() => arquivo.current?.click()}>
              {field.value ? "Trocar logo" : "Escolher logo"}
            </Button>
            {field.value && (
              <Button variante="fantasma" tamanho="pequeno" onClick={() => field.onChange("")}>
                Remover
              </Button>
            )}
          </div>
        )}
        <input
          ref={arquivo}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          aria-label="Arquivo da logo"
          className="hidden"
          onChange={(e) => {
            void escolher(e.target.files?.[0]);
            // Escolher o mesmo arquivo de novo (depois de remover) também precisa disparar.
            e.target.value = "";
          }}
        />
      </div>
    </div>
  );
}
