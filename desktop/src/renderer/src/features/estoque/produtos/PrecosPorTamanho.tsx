import type { UseFormReturn } from "react-hook-form";
import { CampoMoeda } from "@/shared/inputs/CampoMoeda";
import { useSomenteLeitura } from "@/shared/form/contexto";
import type { ValoresDeProduto } from "./valores";

/**
 * O preço de cada tamanho, com o preço por tamanho ligado: uma linha por tamanho, varejo e atacado. Em branco (zero) o tamanho
 * usa o preço do produto, que aparece de dica no campo.
 */
export function PrecosPorTamanho({ form, tamanhos }: { form: UseFormReturn<ValoresDeProduto>; tamanhos: string[] }) {
  const somenteLeitura = useSomenteLeitura();
  const varejo = form.watch("precosVarejoDosTamanhos");
  const atacado = form.watch("precosAtacadoDosTamanhos");
  if (tamanhos.length === 0) return <p className="text-sm text-suave sm:col-span-3">Escolha a grade para definir o preço de cada tamanho.</p>;

  const definir = (campo: "precosVarejoDosTamanhos" | "precosAtacadoDosTamanhos", tamanho: string, centavos: number) =>
    form.setValue(`${campo}.${tamanho}`, centavos, { shouldDirty: true, shouldValidate: true });

  return (
    <div className="flex flex-col gap-2 sm:col-span-3" role="group" aria-label="Preço de cada tamanho">
      <span className="text-[0.8rem] text-suave">Tamanho em branco usa o preço do produto.</span>
      <ul className="grid gap-2 sm:grid-cols-2">
        {tamanhos.map((t) => (
          <li key={t} className="flex items-center gap-2 rounded-padrao border border-borda bg-cartao px-2 py-1.5">
            <span className="w-10 shrink-0 truncate text-sm font-medium text-tinta" title={t}>
              {t}
            </span>
            <CampoMoeda valor={varejo[t] ?? 0} aoMudar={(c) => definir("precosVarejoDosTamanhos", t, c)} disabled={somenteLeitura} aria-label={`Preço de varejo do tamanho ${t}`} />
            <CampoMoeda valor={atacado[t] ?? 0} aoMudar={(c) => definir("precosAtacadoDosTamanhos", t, c)} disabled={somenteLeitura} aria-label={`Preço de atacado do tamanho ${t}`} />
          </li>
        ))}
      </ul>
    </div>
  );
}
