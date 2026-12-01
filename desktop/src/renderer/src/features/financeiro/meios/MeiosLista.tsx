import { useState } from "react";
import { Button } from "@/shared/ui/button";
import { useNotificar } from "@/shared/ui/Toasts";
import { IconeDoMeio } from "@/shared/ui/IconeDoMeio";
import { avisarMudanca } from "@/shared/lib/mudancas";
import type { ColunaGrid } from "@/shared/grid/logica";
import { ListaDeCadastro } from "@/app/ListaDeCadastro";
import { alterarSituacaoDoMeio, carregarMeios, criarMeiosComuns, type MeioResumo } from "./api";
import { CADASTRO_DE_MEIOS } from "./cadastro";
import { rotuloDoTipo, TIPOS } from "./valores";

const SIM_NAO = [{ valor: "true", rotulo: "Sim" }, { valor: "false", rotulo: "Não" }];

// Os `id` de nome, tipo e ativo são os nomes que o servidor publica para ordenar e filtrar (ver MeioDePagamentoService).
const COLUNAS: ColunaGrid<MeioResumo>[] = [
  { id: "nome", titulo: "Meio de pagamento", celula: (m) => m.nome, larguraPadrao: 260, ordenavel: true, filtro: { tipo: "texto" } },
  { id: "tipo", titulo: "Tipo", celula: (m) => (
      <span className="inline-flex items-center gap-2">
        <IconeDoMeio tipo={m.tipo} className="size-4 shrink-0 text-suave" />
        {rotuloDoTipo(m.tipo)}
      </span>
    ), grupo: (m) => rotuloDoTipo(m.tipo), larguraPadrao: 180, ordenavel: true, agrupavel: true, filtro: { tipo: "selecao", opcoes: TIPOS } },
  { id: "contaBancaria", titulo: "Cai na conta", celula: (m) => m.contaBancaria ?? "—", larguraPadrao: 220 },
  { id: "aceitaParcelas", titulo: "Parcelas", celula: (m) => (m.aceitaParcelas ? "Aceita" : "À vista"), larguraPadrao: 110 },
  { id: "ativo", titulo: "Ativo", celula: (m) => (m.ativo ? "Sim" : "Não"), ordenavel: true, agrupavel: true, filtro: { tipo: "selecao", opcoes: SIM_NAO, emPilulas: true } },
];

/** A ação da lista vazia: cria Dinheiro, PIX, débito e crédito de uma vez, para a empresa não começar do zero. */
function CriarMeiosComuns({ recarregar }: { recarregar: () => void }) {
  const notificar = useNotificar();
  const [criando, setCriando] = useState(false);

  async function criar() {
    setCriando(true);
    const criados = await criarMeiosComuns();
    setCriando(false);
    if (criados === null) {
      notificar({ tipo: "erro", texto: "Não foi possível criar os meios de pagamento." });
      return;
    }
    avisarMudanca(CADASTRO_DE_MEIOS.raiz);
    notificar({ tipo: "sucesso", texto: criados > 0 ? `${criados} meios de pagamento criados.` : "Esses meios já existem." });
    recarregar();
  }

  return (
    <Button disabled={criando} onClick={() => void criar()}>
      Criar os meios mais comuns
    </Button>
  );
}

export function MeiosLista() {
  return (
    <ListaDeCadastro
      textos={CADASTRO_DE_MEIOS}
      raiz={CADASTRO_DE_MEIOS.raiz}
      colunas={COLUNAS}
      carregar={carregarMeios}
      alterarSituacao={alterarSituacaoDoMeio}
      acaoVazia={(recarregar) => <CriarMeiosComuns recarregar={recarregar} />}
    />
  );
}
