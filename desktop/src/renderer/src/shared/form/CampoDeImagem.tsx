import { useRef } from "react";
import { useController, type Control, type FieldValues, type Path } from "react-hook-form";
import { useSomenteLeitura } from "@/shared/form/contexto";
import { paraBase64, reduzirLogo } from "@/shared/lib/imagem";
import { Button } from "@/shared/ui/button";
import { useNotificar } from "@/shared/ui/Toasts";

/** O que vai para o servidor: o arquivo novo, vazio para remover, ou nulo para manter a que está. */
export function imagemDoPedido(imagem: string): string | null {
  if (imagem === "") return "";
  return imagem.startsWith("data:") ? imagem.slice(imagem.indexOf(",") + 1) : null;
}

/**
 * Uma imagem pequena (logo, selo), reduzida e em PNG para manter a transparência. O valor é o endereço da imagem atual, um
 * "data:" quando se escolheu outra, ou vazio quando não há (ou foi removida). `coisa` é como a tela a chama ("logo").
 */
export function CampoDeImagem<T extends FieldValues>({ controle, nome, coisa, alt, descricao }: { controle: Control<T>; nome: Path<T>; coisa: string; alt: string; descricao: string }) {
  const { field } = useController({ control: controle, name: nome });
  const valor = field.value as string;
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
        {valor ? <img src={valor} alt={alt} className="size-full object-contain" /> : `Sem ${coisa}`}
      </span>
      <div className="flex flex-col gap-2">
        <p className="text-sm">{descricao}</p>
        {!somenteLeitura && (
          <div className="flex gap-2">
            <Button variante="contorno" tamanho="pequeno" onClick={() => arquivo.current?.click()}>
              {valor ? "Trocar" : "Escolher"} {coisa}
            </Button>
            {valor && (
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
          aria-label={`Arquivo da ${coisa}`}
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
