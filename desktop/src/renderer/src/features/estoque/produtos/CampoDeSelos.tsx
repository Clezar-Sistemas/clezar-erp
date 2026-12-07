import { useController, type Control } from "react-hook-form";
import { carregarSelos } from "@/features/estoque/selos/api";
import { CADASTRO_DE_SELOS } from "@/features/estoque/selos/cadastro";
import { useSomenteLeitura } from "@/shared/form/contexto";
import { useOpcoesDoCadastro } from "@/shared/form/useOpcoesDoCadastro";
import { cn } from "@/shared/lib/utils";
import type { ProdutoCompleto } from "./api";
import type { ValoresDeProduto } from "./valores";

/** Os selos do produto: um botão por selo, que liga e desliga. Os desativados só aparecem em quem já os tem. */
export function CampoDeSelos({ controle, atuais }: { controle: Control<ValoresDeProduto>; atuais: ProdutoCompleto["selos"] }) {
  const { field } = useController({ control: controle, name: "seloIds" });
  const somenteLeitura = useSomenteLeitura();
  const { registros, carregando, falhou } = useOpcoesDoCadastro(carregarSelos, "", null, CADASTRO_DE_SELOS.raiz, "os selos");

  const ativos = registros ?? [];
  const selos = [...ativos, ...atuais.filter((a) => !ativos.some((s) => s.id === a.id))];

  if (selos.length === 0) {
    return <p className="text-sm text-suave">{carregando ? "Carregando..." : falhou ? "—" : "Nenhum selo cadastrado. Crie em Estoque › Selos."}</p>;
  }

  return (
    <div role="group" aria-label="Selos" className="flex flex-wrap gap-2">
      {selos.map((selo) => {
        const marcado = field.value.includes(selo.id);
        return (
          <button
            key={selo.id}
            type="button"
            aria-pressed={marcado}
            disabled={somenteLeitura}
            onClick={() => field.onChange(marcado ? field.value.filter((id) => id !== selo.id) : [...field.value, selo.id])}
            className={cn("flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm", marcado ? "border-primaria bg-primaria/10 font-medium" : "border-borda text-suave")}
          >
            {selo.imagemUrl && <img src={selo.imagemUrl} alt="" className="size-5 object-contain" />}
            {selo.nome}
          </button>
        );
      })}
    </div>
  );
}
