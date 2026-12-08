import { useMemo, useRef, useState } from "react";
import { DataGrid, type AcaoDaGrid } from "@/shared/grid/DataGrid";
import type { ColunaGrid } from "@/shared/grid/logica";
import { Selo, type TomDoSelo } from "@/shared/ui/selo";
import { IconeConfirmar, IconeLixeira } from "@/shared/ui/icones";
import { Dialogo } from "@/shared/ui/Dialogo";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/campos";
import { useNotificar } from "@/shared/ui/Toasts";
import { formatarData } from "@/shared/lib/formatos";
import { cn } from "@/shared/lib/utils";
import { useOpcoesDoCadastro } from "@/shared/form/useOpcoesDoCadastro";
import { carregarContasBancarias } from "@/features/financeiro/contas/api";
import { Campo } from "@/shared/ui/Campo";
import { reais } from "@/features/financeiro/titulos/valores";
import { carregarTransacoes, desfazerConciliacao, ignorarTransacao, reabrirTransacao, type StatusDaTransacao, type TransacaoBancaria } from "./api";
import { ConciliarTransacao } from "./ConciliarTransacao";
import { ImportarExtrato } from "./ImportarExtrato";

const ROTULOS: Record<StatusDaTransacao, string> = { Pendente: "Pendente", Conciliada: "Conciliada", Ignorada: "Ignorada" };
const TONS: Record<StatusDaTransacao, TomDoSelo> = { Pendente: "alerta", Conciliada: "sucesso", Ignorada: "neutro" };
const STATUS = (Object.keys(ROTULOS) as StatusDaTransacao[]).map((valor) => ({ valor, rotulo: ROTULOS[valor] }));

function colunas(contas: { valor: string; rotulo: string }[]): ColunaGrid<TransacaoBancaria>[] {
  return [
    { id: "data", titulo: "Data", celula: (t) => formatarData(t.data), larguraPadrao: 120, ordenavel: true, filtro: { tipo: "periodo" } },
    { id: "conta", titulo: "Conta", celula: (t) => t.conta, larguraPadrao: 200, filtro: { tipo: "selecao", opcoes: contas } },
    { id: "descricao", titulo: "Descrição no banco", celula: (t) => t.descricao, larguraPadrao: 340 },
    {
      id: "valor",
      titulo: "Valor",
      // Crédito em verde e débito em vermelho, com o sinal: a cor sozinha não basta.
      celula: (t) => <span className={cn("tabular-nums", Number(t.valor) < 0 ? "text-perigo" : "text-sucesso")}>{Number(t.valor) > 0 ? `+${reais(t.valor)}` : reais(t.valor)}</span>,
      larguraPadrao: 150,
      ordenavel: true,
      alinharDireita: true,
    },
    {
      id: "status",
      titulo: "Situação",
      celula: (t) => (
        <span title={t.motivo ?? undefined}>
          <Selo tom={TONS[t.status]}>{ROTULOS[t.status]}</Selo>
        </span>
      ),
      larguraPadrao: 140,
      ordenavel: true,
      filtro: { tipo: "selecao", opcoes: STATUS, emPilulas: true, todos: "Todas" },
    },
  ];
}

/**
 * Os lançamentos do extrato do banco (importados do OFX) e o que falta ligar aos títulos. Abre mostrando os pendentes. "Conciliar" liga o
 * lançamento aos títulos que ele pagou e lança as baixas; "Ignorar" deixa de fora o que não é da empresa ou já foi lançado à mão.
 */
export function ConciliacaoLista() {
  const notificar = useNotificar();
  const recarregar = useRef<(() => void) | null>(null);
  const contas = useOpcoesDoCadastro(carregarContasBancarias, "", null, "financeiro/contas", "as contas");
  const colunasComContas = useMemo(() => colunas(contas.opcoes.map((o) => ({ valor: o.valor, rotulo: o.rotulo }))), [contas.opcoes]);
  const [importando, setImportando] = useState(false);
  const [conciliando, setConciliando] = useState<TransacaoBancaria | null>(null);
  const [ignorando, setIgnorando] = useState<TransacaoBancaria | null>(null);
  const [desfazendo, setDesfazendo] = useState<TransacaoBancaria | null>(null);

  async function reabrir(t: TransacaoBancaria) {
    const resultado = await reabrirTransacao(t.id);
    if (resultado.ok) {
      notificar({ tipo: "sucesso", texto: "Lançamento reaberto." });
      recarregar.current?.();
    } else {
      notificar({ tipo: "erro", texto: resultado.erro ?? "Não foi possível reabrir o lançamento." });
    }
  }

  function acoes(t: TransacaoBancaria): AcaoDaGrid[] {
    if (t.status === "Ignorada") {
      return [{ id: "reabrir", rotulo: `Reabrir o lançamento de ${formatarData(t.data)}`, rotuloDoMenu: "Reabrir", icone: <IconeConfirmar />, aoClicar: () => void reabrir(t) }];
    }
    if (t.status === "Conciliada") {
      return [{ id: "desfazer", rotulo: `Desfazer a conciliação de ${formatarData(t.data)}`, rotuloDoMenu: "Desfazer conciliação", icone: <IconeLixeira />, tom: "perigo", aoClicar: () => setDesfazendo(t) }];
    }
    const pendente = t.status === "Pendente";
    return [
      {
        id: "conciliar",
        rotulo: `Conciliar o lançamento de ${formatarData(t.data)}`,
        rotuloDoMenu: "Conciliar",
        icone: <IconeConfirmar />,
        tom: "sucesso",
        indisponivelPorque: pendente ? undefined : "Este lançamento já foi conciliado.",
        aoClicar: () => setConciliando(t),
      },
      {
        id: "ignorar",
        rotulo: `Ignorar o lançamento de ${formatarData(t.data)}`,
        rotuloDoMenu: "Ignorar",
        icone: <IconeLixeira />,
        secundaria: true,
        indisponivelPorque: pendente ? undefined : "Só se ignora um lançamento pendente.",
        aoClicar: () => setIgnorando(t),
      },
    ];
  }

  return (
    <>
      <h1 className="sr-only">Conciliação bancária</h1>
      <DataGrid<TransacaoBancaria>
        chave="conciliacao-bancaria"
        titulo="Conciliação bancária"
        colunas={colunasComContas}
        carregar={carregarTransacoes}
        idDaLinha={(t) => t.id}
        acoes={(t) => acoes(t)}
        filtrosIniciais={{ status: "Pendente" }}
        novo={{ rotulo: "Importar extrato", aoClicar: () => setImportando(true) }}
        recarregarRef={recarregar}
        mensagemVazia="Nenhum lançamento. Use o botão + para importar o extrato OFX do banco."
      />
      <ImportarExtrato aberto={importando} aoFechar={() => setImportando(false)} aoImportado={() => recarregar.current?.()} />
      <ConciliarTransacao transacao={conciliando} aoFechar={() => setConciliando(null)} aoConciliado={() => recarregar.current?.()} />
      <DesfazerLancamento transacao={desfazendo} aoFechar={() => setDesfazendo(null)} aoDesfeito={() => recarregar.current?.()} />
      <IgnorarLancamento transacao={ignorando} aoFechar={() => setIgnorando(null)} aoIgnorado={() => recarregar.current?.()} />
    </>
  );
}

function IgnorarLancamento({ transacao, aoFechar, aoIgnorado }: { transacao: TransacaoBancaria | null; aoFechar: () => void; aoIgnorado: () => void }) {
  const notificar = useNotificar();
  const [motivo, setMotivo] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function ignorar() {
    if (!transacao || enviando) return;
    setEnviando(true);
    try {
      const resultado = await ignorarTransacao(transacao.id, motivo.trim() || null);
      if (!resultado.ok) {
        notificar({ tipo: "erro", texto: resultado.erro ?? "Não foi possível ignorar o lançamento." });
        return;
      }
      notificar({ tipo: "sucesso", texto: "Lançamento ignorado." });
      aoIgnorado();
      aoFechar();
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Dialogo aberto={transacao !== null} aoFechar={aoFechar} titulo="Ignorar lançamento" largura="max-w-md" key={transacao?.id ?? "nenhum"}>
      {transacao && (
        <form
          className="flex flex-col gap-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void ignorar();
          }}
        >
          <p className="text-sm text-suave">
            {transacao.descricao} ({reais(transacao.valor)}) fica de fora da conciliação. Dá para reabrir depois.
          </p>
          <Campo rotulo="Motivo (opcional)">{(id) => <Input id={id} data-foco-inicial maxLength={300} value={motivo} onChange={(e) => setMotivo(e.target.value)} />}</Campo>
          <div className="flex justify-end gap-3">
            <Button type="button" variante="fantasma" onClick={aoFechar}>
              Voltar
            </Button>
            <Button type="submit" motivoDesabilitado={enviando ? "Ignorando..." : undefined}>
              {enviando ? "Ignorando..." : "Ignorar"}
            </Button>
          </div>
        </form>
      )}
    </Dialogo>
  );
}

/** Pergunta antes de desfazer: as baixas que a conciliação lançou são estornadas e o lançamento volta a pendente. */
function DesfazerLancamento({ transacao, aoFechar, aoDesfeito }: { transacao: TransacaoBancaria | null; aoFechar: () => void; aoDesfeito: () => void }) {
  const notificar = useNotificar();
  const [motivo, setMotivo] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function desfazer() {
    if (!transacao || enviando) return;
    setEnviando(true);
    try {
      const resultado = await desfazerConciliacao(transacao.id, motivo.trim() || null);
      if (!resultado.ok) {
        notificar({ tipo: "erro", texto: resultado.erro ?? "Não foi possível desfazer a conciliação." });
        return;
      }
      notificar({ tipo: "sucesso", texto: "Conciliação desfeita: o lançamento voltou a pendente." });
      aoDesfeito();
      aoFechar();
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Dialogo aberto={transacao !== null} aoFechar={aoFechar} titulo="Desfazer a conciliação" largura="max-w-md" key={transacao?.id ?? "nenhum"}>
      {transacao && (
        <form
          className="flex flex-col gap-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void desfazer();
          }}
        >
          <p className="text-sm text-suave">
            {transacao.descricao} ({reais(transacao.valor)}): as baixas que a conciliação lançou são estornadas (os títulos voltam a dever o valor e a conta recebe o lançamento contrário). As baixas que já existiam só deixam de estar ligadas ao banco.
          </p>
          <Campo rotulo="Motivo (opcional)">{(id) => <Input id={id} data-foco-inicial maxLength={300} value={motivo} onChange={(e) => setMotivo(e.target.value)} />}</Campo>
          <div className="flex justify-end gap-3">
            <Button type="button" variante="fantasma" onClick={aoFechar}>
              Voltar
            </Button>
            <Button type="submit" variante="perigo" motivoDesabilitado={enviando ? "Desfazendo..." : undefined}>
              {enviando ? "Desfazendo..." : "Desfazer conciliação"}
            </Button>
          </div>
        </form>
      )}
    </Dialogo>
  );
}
