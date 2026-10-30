import { useConfirmar } from "@/components/Confirmacao";
import { IconeCopiar, IconeInativar, IconeLapis, IconeOlho, IconeReativar } from "@/components/icones";
import { useNotificar } from "@/components/Toasts";
import { useNavegacao } from "@/lib/navegacao";
import { TelaDeListagem } from "@/components/TelaDeListagem";
import type { ColunaGrid } from "@/grid/logica";
import { formatarDocumento, formatarTelefone } from "@/lib/documentos";
import { alterarSituacao, carregarClientes, type ClienteResumo } from "./api";

const SIM_NAO = [{ valor: "true", rotulo: "Sim" }, { valor: "false", rotulo: "Não" }];

// Os `id` são os nomes que o servidor publica para ordenar e filtrar (ver ClienteService).
const COLUNAS: ColunaGrid<ClienteResumo>[] = [
  { id: "nome", titulo: "Nome", celula: (c) => c.nome, larguraPadrao: 260, ordenavel: true, filtro: { tipo: "texto" } },
  { id: "documento", titulo: "CPF/CNPJ", celula: (c) => formatarDocumento(c.documento) || "—", ordenavel: true },
  { id: "telefone", titulo: "Telefone", celula: (c) => (c.telefone ? formatarTelefone(c.telefone) : "—"), ordenavel: true },
  { id: "cidade", titulo: "Cidade", celula: (c) => (c.cidade ? `${c.cidade}${c.uf ? `/${c.uf}` : ""}` : "—"), ordenavel: true, agrupavel: true, grupo: (c) => (c.cidade ? `${c.cidade}${c.uf ? `/${c.uf}` : ""}` : ""), filtro: { tipo: "texto" } },
  { id: "ehRevendedora", titulo: "Revendedora", celula: (c) => (c.ehRevendedora ? "Sim" : "Não"), ordenavel: true, agrupavel: true, filtro: { tipo: "selecao", opcoes: SIM_NAO } },
  { id: "ativo", titulo: "Ativo", celula: (c) => (c.ativo ? "Sim" : "Não"), ordenavel: true, agrupavel: true, filtro: { tipo: "selecao", opcoes: SIM_NAO } },
];

export function ClientesLista() {
  const { abrir } = useNavegacao();
  const confirmar = useConfirmar();
  const notificar = useNotificar();

  async function mudarSituacao(c: ClienteResumo, recarregar: () => void) {
    const inativar = c.ativo;
    if (inativar) {
      const sim = await confirmar({
        titulo: "Inativar cliente?",
        mensagem: `${c.nome} deixa de aparecer nas buscas de venda, ficha e encomenda. O histórico é mantido e você pode reativar depois.`,
        confirmar: "Inativar",
        perigo: true,
      });
      if (!sim) return;
    }
    if (await alterarSituacao(c.id, !inativar)) {
      notificar({ tipo: "sucesso", texto: inativar ? "Cliente inativado." : "Cliente reativado." });
      recarregar();
    } else {
      notificar({ tipo: "erro", texto: "Não foi possível alterar a situação do cliente." });
    }
  }

  return (
    <TelaDeListagem
      nome="Clientes"
      colunas={COLUNAS}
      carregar={carregarClientes}
      idDaLinha={(c) => c.id}
      // Duplo clique e Enter abrem para edição.
      rotaDaLinha={(c) => `cadastros/clientes/${c.id}/editar`}
      acoes={(c, recarregar) => [
        { id: "ver", rotulo: `Visualizar ${c.nome}`, rotuloDoMenu: "Visualizar", icone: <IconeOlho />, tom: "info", aoClicar: () => void abrir(`cadastros/clientes/${c.id}`) },
        { id: "editar", rotulo: `Editar ${c.nome}`, rotuloDoMenu: "Editar", icone: <IconeLapis />, tom: "amarelo", aoClicar: () => void abrir(`cadastros/clientes/${c.id}/editar`) },
        {
          id: "situacao",
          rotulo: c.ativo ? `Inativar ${c.nome}` : `Reativar ${c.nome}`,
          rotuloDoMenu: c.ativo ? "Inativar" : "Reativar",
          icone: c.ativo ? <IconeInativar /> : <IconeReativar />,
          tom: c.ativo ? "perigo" : "sucesso",
          aoClicar: () => void mudarSituacao(c, recarregar),
        },
        { id: "duplicar", rotulo: "Duplicar", icone: <IconeCopiar />, secundaria: true, aoClicar: () => void abrir(`cadastros/clientes/${c.id}/duplicar`) },
      ]}
      novo={{ rotulo: "Novo cliente", rota: "cadastros/clientes/novo" }}
      filtrosIniciais={{ ativo: "true" }}
    />
  );
}
