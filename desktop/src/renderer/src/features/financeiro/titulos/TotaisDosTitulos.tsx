import { cn } from "@/shared/lib/utils";
import type { TotaisDeTitulos } from "./api";
import { reais } from "./valores";

function Total({ rotulo, valor, tom }: { rotulo: string; valor: number | string; tom?: "perigo" | "sucesso" }) {
  return (
    <div className="flex min-w-36 flex-col gap-0.5">
      <dt className="text-xs text-suave">{rotulo}</dt>
      <dd className={cn("text-base font-semibold tabular-nums", tom === "perigo" && Number(valor) > 0 && "text-perigo", tom === "sucesso" && "text-sucesso")}>{reais(valor)}</dd>
    </div>
  );
}

/** Os totais do que a lista mostra: em aberto, vencido, a vencer e quitado. Seguem a busca e os filtros da lista. */
export function TotaisDosTitulos({ totais, lado }: { totais: TotaisDeTitulos | null; lado: "receber" | "pagar" }) {
  return (
    <dl aria-label="Totais da lista" className="flex flex-wrap gap-x-10 gap-y-2 border-b border-borda px-6 py-3">
      <Total rotulo={lado === "receber" ? "A receber em aberto" : "A pagar em aberto"} valor={totais?.aberto ?? 0} />
      <Total rotulo="Vencido" valor={totais?.vencido ?? 0} tom="perigo" />
      <Total rotulo="A vencer" valor={totais?.aVencer ?? 0} />
      <Total rotulo={lado === "receber" ? "Já recebido" : "Já pago"} valor={totais?.quitado ?? 0} tom="sucesso" />
    </dl>
  );
}
