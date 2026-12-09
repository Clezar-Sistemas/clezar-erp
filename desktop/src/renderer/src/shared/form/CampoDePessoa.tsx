import { Campo } from "@/shared/ui/Campo";
import { Combobox } from "@/shared/ui/combobox";
import { IconeUsuario } from "@/shared/ui/icones";
import type { PaginaGrid, ParamsGrid } from "@/shared/grid/logica";
import { useOpcoesDoCadastro } from "./useOpcoesDoCadastro";

interface Props {
  rotulo: string;
  valor: string;
  aoMudar: (id: string) => void;
  carregar: (params: ParamsGrid, sinal: AbortSignal) => Promise<PaginaGrid<{ id: string; nome: string; ativo: boolean }>>;
  /** O cadastro de onde vêm os nomes ("pessoas/clientes"): mudou em outra tela, a lista recarrega. */
  raiz: string;
  nomeAtual?: string;
  /** Nome da escolha "ninguém" (ex.: "Consumidor final"); sem ele, é preciso escolher alguém. */
  semPessoa?: string;
}

/** Escolher um cliente ou revendedor pelo nome, para corrigir um documento que já existe. */
export function CampoDePessoa({ rotulo, valor, aoMudar, carregar, raiz, nomeAtual, semPessoa }: Props) {
  const { opcoes } = useOpcoesDoCadastro(carregar, valor, nomeAtual, raiz, "os nomes");
  return (
    <Campo rotulo={rotulo} icone={<IconeUsuario />}>
      {(id) => <Combobox id={id} valor={valor} aoMudar={aoMudar} opcoes={semPessoa ? [{ valor: "", rotulo: semPessoa }, ...opcoes] : opcoes} digitavel somenteDaLista vazioSemTexto />}
    </Campo>
  );
}
