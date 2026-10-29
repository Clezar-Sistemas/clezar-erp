import { DataGrid } from "@/grid/DataGrid";
import type { ColunaGrid, PaginaGrid, ParamsGrid } from "@/grid/logica";
import { useAtalho } from "@/lib/atalhos";
import { useNavegacao } from "@/lib/navegacao";

interface Props<T> {
  /** Nome da tela, no plural ("Clientes", "Produtos"): título acessível e identificação das visões salvas. */
  nome: string;
  /**
   * Quem guarda as visões salvas deste computador (ex.: "clientes"). Por padrão, o nome em minúsculas e sem acento.
   * Troque só se duas telas tiverem o mesmo nome.
   */
  chave?: string;
  /** As colunas, com o que cada uma tem de ordenação e de filtro (texto, seleção, período, alternância). */
  colunas: ColunaGrid<T>[];
  carregar: (params: ParamsGrid, sinal: AbortSignal) => Promise<PaginaGrid<T>>;
  idDaLinha: (linha: T) => string;
  /** Rota aberta (em outra aba) com duplo clique ou Enter na linha. Sem ela, a linha não abre nada. */
  rotaDaLinha?: (linha: T) => string;
  /** Botão "+" e Ctrl/⌘+N: abre a rota em outra aba. Consultas costumam omitir (quem cria é uma operação, como "Nova venda"). */
  novo?: { rotulo: string; rota: string };
  /** Filtros aplicados na primeira vez (ex.: só os ativos). O usuário pode mudar. */
  filtrosIniciais?: Record<string, string>;
  mensagemVazia?: string;
}

function chaveDoNome(nome: string): string {
  return nome
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/**
 * Tela de listagem padrão, serve para cadastro (com "+") e para consulta (sem ele): barra com filtros, busca,
 * visões salvas e colunas, tabela com ordenação e paginação no servidor. Uma tela nova é só configuração:
 * nome, colunas (com seus filtros), como carregar e quais rotas abrir.
 */
export function TelaDeListagem<T>({ nome, chave, colunas, carregar, idDaLinha, rotaDaLinha, novo, filtrosIniciais, mensagemVazia }: Props<T>) {
  const { abrir } = useNavegacao();
  useAtalho(novo ? { teclas: "mod+n", descricao: novo.rotulo, acao: () => void abrir(novo.rota) } : null);

  return (
    <>
      <h1 className="sr-only">{nome}</h1>
      <DataGrid
        chave={chave ?? chaveDoNome(nome)}
        titulo={nome}
        colunas={colunas}
        carregar={carregar}
        idDaLinha={idDaLinha}
        aoAbrir={rotaDaLinha ? (linha) => void abrir(rotaDaLinha(linha)) : undefined}
        novo={novo ? { rotulo: novo.rotulo, aoClicar: () => void abrir(novo.rota), dica: "Ctrl/⌘+N" } : undefined}
        filtrosIniciais={filtrosIniciais}
        mensagemVazia={mensagemVazia ?? (novo ? "Nada cadastrado ainda. Use o botão + para começar." : "Nada encontrado.")}
      />
    </>
  );
}
