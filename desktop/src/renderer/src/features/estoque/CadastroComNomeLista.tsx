import { useConfirmar } from "@/shared/ui/Confirmacao";
import { IconeCopiar, IconeInativar, IconeLapis, IconeOlho, IconeReativar } from "@/shared/ui/icones";
import { useNotificar } from "@/shared/ui/Toasts";
import { useNavegacao } from "@/app/navegacao";
import { TelaDeListagem } from "@/app/TelaDeListagem";
import type { ColunaGrid } from "@/shared/grid/logica";
import type { CadastroComNome, RegistroResumo } from "./cadastro";

const SIM_NAO = [{ valor: "true", rotulo: "Sim" }, { valor: "false", rotulo: "Não" }];

// Os `id` são os nomes que o servidor publica para ordenar e filtrar (ver CadastroComNomeService).
const COLUNAS: ColunaGrid<RegistroResumo>[] = [
  { id: "nome", titulo: "Nome", celula: (r) => r.nome, larguraPadrao: 320, ordenavel: true, filtro: { tipo: "texto" } },
  { id: "ativo", titulo: "Ativo", celula: (r) => (r.ativo ? "Sim" : "Não"), ordenavel: true, agrupavel: true, filtro: { tipo: "selecao", opcoes: SIM_NAO } },
];

export function CadastroComNomeLista({ cadastro }: { cadastro: CadastroComNome }) {
  const { abrir } = useNavegacao();
  const raiz = cadastro.raiz;
  const confirmar = useConfirmar();
  const notificar = useNotificar();

  async function mudarSituacao(r: RegistroResumo, recarregar: () => void) {
    const inativar = r.ativo;
    if (inativar) {
      const sim = await confirmar({
        titulo: `Inativar ${cadastro.singular}?`,
        mensagem: cadastro.mensagemInativar(r.nome),
        confirmar: "Inativar",
        perigo: true,
      });
      if (!sim) return;
    }
    if (await cadastro.alterarSituacao(r.id, !inativar)) {
      notificar({ tipo: "sucesso", texto: inativar ? cadastro.inativado : cadastro.reativado });
      recarregar();
    } else {
      notificar({ tipo: "erro", texto: `Não foi possível alterar a situação da ${cadastro.singular}.` });
    }
  }

  return (
    <TelaDeListagem
      nome={cadastro.plural}
      colunas={COLUNAS}
      carregar={cadastro.carregar}
      idDaLinha={(r) => r.id}
      // Duplo clique e Enter abrem para edição.
      rotaDaLinha={(r) => `${raiz}/${r.id}/editar`}
      acoes={(r, recarregar) => [
        { id: "ver", rotulo: `Visualizar ${r.nome}`, rotuloDoMenu: "Visualizar", icone: <IconeOlho />, tom: "info", aoClicar: () => void abrir(`${raiz}/${r.id}`) },
        { id: "editar", rotulo: `Editar ${r.nome}`, rotuloDoMenu: "Editar", icone: <IconeLapis />, tom: "amarelo", aoClicar: () => void abrir(`${raiz}/${r.id}/editar`) },
        {
          id: "situacao",
          rotulo: r.ativo ? `Inativar ${r.nome}` : `Reativar ${r.nome}`,
          rotuloDoMenu: r.ativo ? "Inativar" : "Reativar",
          icone: r.ativo ? <IconeInativar /> : <IconeReativar />,
          tom: r.ativo ? "perigo" : "sucesso",
          aoClicar: () => void mudarSituacao(r, recarregar),
        },
        { id: "duplicar", rotulo: "Duplicar", icone: <IconeCopiar />, secundaria: true, aoClicar: () => void abrir(`${raiz}/${r.id}/duplicar`) },
      ]}
      novo={{ rotulo: cadastro.novo, rota: `${raiz}/novo` }}
      filtrosIniciais={{ ativo: "true" }}
    />
  );
}
