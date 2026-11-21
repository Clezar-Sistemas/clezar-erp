import { useController, type Control, type FieldValues, type Path } from "react-hook-form";
import { useSomenteLeitura } from "@/shared/form/contexto";
import { useOpcoesDoCadastro } from "@/shared/form/useOpcoesDoCadastro";
import { carregarEmpresas } from "../empresas/api";
import { RAIZ_DE_EMPRESAS } from "../empresas/cadastro";

/** As empresas em que o usuário pode entrar: uma caixa de marcar por empresa ativa. O valor do formulário é a lista de ids. */
export function CampoDeEmpresas<T extends FieldValues>({ controle, nome }: { controle: Control<T>; nome: Path<T> }) {
  const somenteLeitura = useSomenteLeitura();
  const { field } = useController({ control: controle, name: nome });
  const escolhidas = (field.value ?? []) as string[];
  const { registros, carregando } = useOpcoesDoCadastro(carregarEmpresas, "", null, RAIZ_DE_EMPRESAS, "as empresas");

  // Empresa já vinculada que foi desativada depois continua na lista: salvar não pode desvincular sem a pessoa pedir.
  const ativas = (registros ?? []).map((e) => ({ id: e.id, nome: e.nome }));
  const inativas = escolhidas.filter((id) => !ativas.some((e) => e.id === id)).map((id) => ({ id, nome: "Empresa inativa" }));
  const opcoes = [...ativas, ...inativas];

  function alternar(id: string, marcada: boolean) {
    field.onChange(marcada ? [...escolhidas, id] : escolhidas.filter((e) => e !== id));
  }

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="text-[0.8rem] text-suave">Empresas com acesso</legend>
      {carregando && <p className="text-sm text-suave">Carregando empresas...</p>}
      {!carregando && opcoes.length === 0 && <p className="text-sm text-suave">Nenhuma empresa ativa. Cadastre uma empresa antes de criar usuários.</p>}
      <ul className="flex flex-col gap-1">
        {opcoes.map((e) => (
          <li key={e.id}>
            <label className="flex w-fit cursor-pointer items-center gap-2 text-sm has-disabled:cursor-default">
              <input type="checkbox" className="size-4 accent-[var(--primaria)]" checked={escolhidas.includes(e.id)} disabled={somenteLeitura} onChange={(ev) => alternar(e.id, ev.target.checked)} />
              {e.nome}
            </label>
          </li>
        ))}
      </ul>
    </fieldset>
  );
}
