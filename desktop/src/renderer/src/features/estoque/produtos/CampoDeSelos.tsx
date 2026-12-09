import { useState } from "react";
import { useController, type Control } from "react-hook-form";
import { carregarSelos } from "@/features/estoque/selos/api";
import { CADASTRO_DE_SELOS } from "@/features/estoque/selos/cadastro";
import { useSomenteLeitura } from "@/shared/form/contexto";
import { useOpcoesDoCadastro } from "@/shared/form/useOpcoesDoCadastro";
import { IconeFechar, IconeMais } from "@/shared/ui/icones";
import { MenuDeAcoes } from "@/shared/ui/MenuDeAcoes";
import type { ProdutoCompleto } from "./api";
import type { ValoresDeProduto } from "./valores";

/**
 * Os selos do produto: os escolhidos aparecem como etiquetas (com × para tirar) e o botão "Adicionar selo" abre a lista dos
 * que ainda faltam. Os desativados só aparecem em quem já os tem.
 */
export function CampoDeSelos({ controle, atuais }: { controle: Control<ValoresDeProduto>; atuais: ProdutoCompleto["selos"] }) {
  const { field } = useController({ control: controle, name: "seloIds" });
  const somenteLeitura = useSomenteLeitura();
  const { registros, carregando, falhou } = useOpcoesDoCadastro(carregarSelos, "", null, CADASTRO_DE_SELOS.raiz, "os selos");
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);

  const ativos = registros ?? [];
  const todos = [...ativos, ...atuais.filter((a) => !ativos.some((s) => s.id === a.id))];
  const escolhidos = todos.filter((s) => field.value.includes(s.id));
  const faltam = ativos.filter((s) => !field.value.includes(s.id));

  if (todos.length === 0) {
    return <p className="text-sm text-suave">{carregando ? "Carregando..." : falhou ? "—" : "Nenhum selo cadastrado. Crie em Estoque › Selos."}</p>;
  }

  return (
    <div role="group" aria-label="Selos" className="flex flex-wrap items-center gap-2.5">
      {escolhidos.map((selo) => (
        <span key={selo.id} className="flex items-center gap-2.5 rounded-padrao border border-primaria bg-primaria/10 py-1.5 pl-1.5 pr-2 text-sm font-medium">
          {selo.imagemUrl && <img src={selo.imagemUrl} alt="" className="size-10 shrink-0 rounded-sm bg-fundo object-contain" />}
          {selo.nome}
          {!somenteLeitura && (
            <button type="button" aria-label={`Remover selo ${selo.nome}`} className="cursor-pointer rounded-full p-0.5 text-suave hover:text-texto" onClick={() => field.onChange(field.value.filter((id) => id !== selo.id))}>
              <IconeFechar className="size-3.5" />
            </button>
          )}
        </span>
      ))}
      {!somenteLeitura && (
        <button
          type="button"
          data-menu-gatilho
          disabled={faltam.length === 0}
          title={faltam.length === 0 ? "Todos os selos já estão no produto." : undefined}
          className="flex cursor-pointer items-center gap-1.5 rounded-full border border-dashed border-borda px-3 py-1.5 text-sm text-suave hover:bg-realce disabled:cursor-not-allowed disabled:opacity-40"
          onClick={(e) => {
            const caixa = e.currentTarget.getBoundingClientRect();
            setMenu(menu ? null : { x: caixa.left, y: caixa.bottom + 4 });
          }}
        >
          <IconeMais className="size-3.5" />
          Adicionar selo
        </button>
      )}
      {menu && <MenuDeAcoes x={menu.x} y={menu.y} rotulo="Selos disponíveis" aoFechar={() => setMenu(null)} itens={faltam.map((s) => ({ id: s.id, rotulo: s.nome, icone: s.imagemUrl ? <img src={s.imagemUrl} alt="" className="size-6 object-contain" /> : undefined, aoClicar: () => field.onChange([...field.value, s.id]) }))} />}
    </div>
  );
}
