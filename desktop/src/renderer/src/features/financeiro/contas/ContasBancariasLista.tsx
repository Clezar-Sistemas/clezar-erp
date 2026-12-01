import type { ColunaGrid } from "@/shared/grid/logica";
import { ListaDeCadastro } from "@/app/ListaDeCadastro";
import { BancoDaConta } from "../bancos/BancoDaConta";
const SIM_NAO = [{ valor: "true", rotulo: "Sim" }, { valor: "false", rotulo: "Não" }];
import { alterarSituacaoDeContaBancaria, carregarContasBancarias, type ContaBancariaResumo } from "./api";
import { CADASTRO_DE_CONTAS_BANCARIAS } from "./cadastro";
import { TIPOS_DE_CONTA } from "./valores";

const ROTULO_DO_TIPO = new Map(TIPOS_DE_CONTA.map((t) => [t.valor, t.rotulo]));

// Os `id` são os nomes que o servidor publica para ordenar e filtrar (ver ContaBancariaService).
const COLUNAS: ColunaGrid<ContaBancariaResumo>[] = [
  { id: "nome", titulo: "Conta", celula: (c) => c.nome, larguraPadrao: 260, ordenavel: true, filtro: { tipo: "texto" } },
  { id: "tipo", titulo: "Tipo", celula: (c) => ROTULO_DO_TIPO.get(c.tipo) ?? c.tipo, larguraPadrao: 220, ordenavel: true, agrupavel: true, filtro: { tipo: "selecao", opcoes: TIPOS_DE_CONTA } },
  { id: "banco", titulo: "Banco", celula: (c) => <BancoDaConta nome={c.banco} />, grupo: (c) => c.banco ?? "", larguraPadrao: 260 },
  { id: "agencia", titulo: "Agência", celula: (c) => c.agencia ?? "—", larguraPadrao: 110 },
  { id: "numero", titulo: "Conta", celula: (c) => c.numero ?? "—", larguraPadrao: 140 },
  { id: "ativo", titulo: "Ativo", celula: (c) => (c.ativo ? "Sim" : "Não"), ordenavel: true, agrupavel: true, filtro: { tipo: "selecao", opcoes: SIM_NAO, emPilulas: true } },
];

export function ContasBancariasLista() {
  return (
    <ListaDeCadastro
      textos={CADASTRO_DE_CONTAS_BANCARIAS}
      raiz={CADASTRO_DE_CONTAS_BANCARIAS.raiz}
      colunas={COLUNAS}
      carregar={carregarContasBancarias}
      alterarSituacao={alterarSituacaoDeContaBancaria}
    />
  );
}
