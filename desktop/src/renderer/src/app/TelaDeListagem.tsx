import type { ReactNode } from "react";
import { DataGrid, type AcaoDaGrid, type AcaoEmLote } from "@/shared/grid/DataGrid";
import type { ColunaGrid, PaginaGrid, ParamsGrid } from "@/shared/grid/logica";
import { useNavegacao } from "@/app/navegacao";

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
  /** Rota aberta (em outra aba) com Enter na linha (ou pelo ícone de abrir da linha) (nos cadastros, a edição). Sem ela, a linha não abre nada. */
  rotaDaLinha?: (linha: T) => string;
  /** Ações da linha (botões na primeira coluna, "mais opções" e menu do botão direito). `recarregar` atualiza a lista. */
  acoes?: (linha: T, recarregar: () => void) => AcaoDaGrid[];
  /** Botão "+": abre a rota em outra aba. Consultas costumam omitir (quem cria é uma operação, como "Nova venda"). */
  novo?: { rotulo: string; rota: string };
  /** Botões da tela ao lado do "+": ver `DataGrid`. */
  extrasDaBarra?: ReactNode;
  /** Filtros aplicados na primeira vez (ex.: só os ativos). O usuário pode mudar. */
  filtrosIniciais?: Record<string, string>;
  mensagemVazia?: string;
  /** Ação oferecida quando a lista está vazia de verdade: ver `DataGrid`. */
  acaoVazia?: (recarregar: () => void) => ReactNode;
  /** Lista em árvore: ver `DataGrid`. */
  arvore?: { nivel: (linha: T) => number };
  /** Linha expansível: ver `DataGrid`. */
  detalhe?: (linha: T) => ReactNode;
  /** Caixas de marcar na primeira coluna e ações sobre as marcadas: ver `DataGrid`. */
  selecao?: { rotulo: (linha: T) => string; acoes: AcaoEmLote<T>[] };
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
export function TelaDeListagem<T>({ nome, chave, colunas, carregar, idDaLinha, rotaDaLinha, acoes, novo, extrasDaBarra, filtrosIniciais, mensagemVazia, acaoVazia, arvore, detalhe, selecao }: Props<T>) {
  const { abrir } = useNavegacao();

  return (
    <>
      <h1 className="sr-only">{nome}</h1>
      <DataGrid
        chave={chave ?? chaveDoNome(nome)}
        titulo={nome}
        colunas={colunas}
        carregar={carregar}
        idDaLinha={idDaLinha}
        acoes={acoes}
        aoAbrir={rotaDaLinha ? (linha) => void abrir(rotaDaLinha(linha)) : undefined}
        novo={novo ? { rotulo: novo.rotulo, aoClicar: () => void abrir(novo.rota) } : undefined}
        extrasDaBarra={extrasDaBarra}
        filtrosIniciais={filtrosIniciais}
        acaoVazia={acaoVazia}
        arvore={arvore}
        detalhe={detalhe}
        selecao={selecao}
        mensagemVazia={mensagemVazia ?? (novo ? "Nada cadastrado ainda. Use o botão + para começar." : "Nada encontrado.")}
      />
    </>
  );
}
