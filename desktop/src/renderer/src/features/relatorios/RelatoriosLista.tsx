import { MODULOS } from "@/app/modulos";
import { RELATORIOS, rotaDoRelatorio, type Relatorio } from "@/app/relatorios";
import { TelaDeListagem } from "@/app/TelaDeListagem";
import type { ColunaGrid } from "@/shared/grid/logica";
import { Selo } from "@/shared/ui/selo";
import { listarRelatorios, nomeDoTipo } from "./listagem";

const nomeDoModulo = (id: string) => MODULOS.find((m) => m.id === id)?.rotulo ?? id;

const COLUNAS: ColunaGrid<Relatorio>[] = [
  { id: "nome", titulo: "Nome", celula: (r) => r.nome, ordenavel: true, larguraPadrao: 320 },
  {
    id: "modulo",
    titulo: "Módulo",
    celula: (r) => nomeDoModulo(r.moduloId),
    ordenavel: true,
    filtro: { tipo: "selecao", opcoes: [...new Set(RELATORIOS.map((r) => r.moduloId))].map((id) => ({ valor: id, rotulo: nomeDoModulo(id) })) },
  },
  {
    id: "tipo",
    titulo: "Tipo",
    celula: (r) => <Selo>{nomeDoTipo(r.tipo)}</Selo>,
    ordenavel: true,
    filtro: { tipo: "selecao", opcoes: (["padrao", "personalizado"] as const).map((t) => ({ valor: t, rotulo: nomeDoTipo(t) })) },
  },
];

/** Cadastro de relatórios. Por enquanto só os padrões, que vêm com o sistema: não há "+" enquanto não houver personalizados. */
export function RelatoriosLista() {
  return (
    <TelaDeListagem
      nome="Cadastro de relatórios"
      colunas={COLUNAS}
      carregar={async (params) => listarRelatorios(RELATORIOS, params, nomeDoModulo)}
      idDaLinha={(r) => r.chave}
      rotaDaLinha={rotaDoRelatorio}
    />
  );
}
