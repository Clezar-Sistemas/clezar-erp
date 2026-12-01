import type { ColunaGrid } from "@/shared/grid/logica";
import { ListaDeCadastro } from "@/app/ListaDeCadastro";
const SIM_NAO = [{ valor: "true", rotulo: "Sim" }, { valor: "false", rotulo: "Não" }];
import { alterarSituacaoDeCondicaoDePagamento, carregarCondicoesDePagamento, type CondicaoDePagamentoResumo } from "./api";
import { CADASTRO_DE_CONDICOES_DE_PAGAMENTO } from "./cadastro";
import { resumoDaCondicao } from "./valores";

// Os `id` de nome e ativo são os nomes que o servidor publica para ordenar e filtrar (ver CadastroComNomeService).
const COLUNAS: ColunaGrid<CondicaoDePagamentoResumo>[] = [
  { id: "nome", titulo: "Condição de pagamento", celula: (f) => f.nome, larguraPadrao: 260, ordenavel: true, filtro: { tipo: "texto" } },
  { id: "parcelas", titulo: "Parcelas", celula: (f) => `${f.numeroDeParcelas}x`, larguraPadrao: 100 },
  { id: "vencimentos", titulo: "Vencimentos", celula: (f) => resumoDaCondicao(f), larguraPadrao: 220 },
  { id: "ativo", titulo: "Ativo", celula: (f) => (f.ativo ? "Sim" : "Não"), ordenavel: true, agrupavel: true, filtro: { tipo: "selecao", opcoes: SIM_NAO, emPilulas: true } },
];

export function CondicoesDePagamentoLista() {
  return (
    <ListaDeCadastro
      textos={CADASTRO_DE_CONDICOES_DE_PAGAMENTO}
      raiz={CADASTRO_DE_CONDICOES_DE_PAGAMENTO.raiz}
      colunas={COLUNAS}
      carregar={carregarCondicoesDePagamento}
      alterarSituacao={alterarSituacaoDeCondicaoDePagamento}
    />
  );
}
