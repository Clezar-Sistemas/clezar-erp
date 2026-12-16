import { useEffect, useRef, useState, type FormEvent } from "react";
import { jaCobrado, linhasProntas, pedidoDaEntrega } from "@/app/entrega/montarEntrega";
import { useEntregarEncomenda } from "@/app/entrega/useEntregarEncomenda";
import { useNavegacao } from "@/app/navegacao";
import { entregarEncomendas, obterEncomenda, obterEncomendaPeloNumero, type Encomenda } from "@/features/encomendas/registros/api";
import { RAIZ_DAS_ENCOMENDAS } from "@/features/encomendas/registros/valores";
import { NovaVenda, type EntregaNaVenda } from "@/features/vendas/registros/NovaVenda";
import { RAIZ_DAS_VENDAS } from "@/features/vendas/registros/valores";
import { avisarMudanca } from "@/shared/lib/mudancas";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/campos";
import { Campo } from "@/shared/ui/Campo";
import { Carregando, EstadoVazio } from "@/shared/ui/Estados";
import { useNotificar } from "@/shared/ui/Toasts";

/** "Fazer a venda da encomenda": sem encomenda na rota, pede o número; com ela, é a tela de venda já preenchida. */
export function EntregaDeEncomendaNaAba({ encomendaId }: { encomendaId?: string }) {
  return encomendaId ? <VendaDaEntrega encomendaId={encomendaId} /> : <PedirNumero />;
}

function PedirNumero() {
  const entregar = useEntregarEncomenda();
  const notificar = useNotificar();
  const [numero, setNumero] = useState("");
  const [buscando, setBuscando] = useState(false);

  async function abrirVenda(e: FormEvent) {
    e.preventDefault();
    if (!numero.trim() || buscando) return;
    setBuscando(true);
    try {
      const encomenda = await obterEncomendaPeloNumero(numero);
      if (encomenda) await entregar(encomenda);
      else notificar({ tipo: "erro", texto: `Não há encomenda com o número ${numero.trim()}.` });
    } finally {
      setBuscando(false);
    }
  }

  return (
    <form className="mx-auto flex max-w-sm flex-col gap-4 px-6 py-16" onSubmit={(e) => void abrirVenda(e)}>
      <h1 className="text-lg font-semibold">Fazer a venda da encomenda</h1>
      <Campo rotulo="Número da encomenda">{(id) => <Input id={id} autoFocus autoComplete="off" value={numero} onChange={(e) => setNumero(e.target.value)} />}</Campo>
      <Button type="submit" ocupado={buscando} motivoDesabilitado={numero.trim() ? undefined : "Digite o número da encomenda."}>
        {buscando ? "Buscando..." : "Abrir venda"}
      </Button>
    </form>
  );
}

function VendaDaEntrega({ encomendaId }: { encomendaId: string }) {
  const { fechar } = useNavegacao();
  const notificar = useNotificar();
  const [encomenda, setEncomenda] = useState<Encomenda | null | undefined>(undefined);
  // A primeira e as que forem juntadas: delas saem os recebíveis que passam para a venda.
  const encomendas = useRef<Encomenda[]>([]);

  useEffect(() => {
    let atual = true;
    void obterEncomenda(encomendaId).then(({ registro }) => {
      if (!atual) return;
      encomendas.current = registro ? [registro] : [];
      setEncomenda(registro ?? null);
    });
    return () => {
      atual = false;
    };
  }, [encomendaId]);

  if (encomenda === undefined) return <Carregando rotulo="Carregando a encomenda" />;
  if (encomenda === null) return <EstadoVazio titulo="Não foi possível abrir a encomenda" descricao="Feche a aba e tente de novo." />;

  const entrega: EntregaNaVenda = {
    referencia: encomenda.referencia,
    clienteId: encomenda.clienteId,
    cliente: encomenda.cliente,
    observacao: encomenda.observacao ?? "",
    linhas: linhasProntas(encomenda),
    jaCobrado: (total, carrinho) => jaCobrado(encomendas.current, total, carrinho),
    async juntar(numero) {
      const outra = await obterEncomendaPeloNumero(numero);
      const linhas = outra && outra.status !== "Cancelada" ? linhasProntas(outra) : [];
      if (!outra || linhas.length === 0) {
        notificar({ tipo: "aviso", texto: outra ? `A ${outra.referencia} não tem peça pronta para vender.` : `Não há encomenda com o número ${numero.trim()}.` });
        return null;
      }
      encomendas.current = [...encomendas.current.filter((e) => e.id !== outra.id), outra];
      return linhas;
    },
    async registrar(venda, vencimentoDoRestante) {
      const resultado = await entregarEncomendas(pedidoDaEntrega(encomenda.clienteId, venda, vencimentoDoRestante));
      if (resultado.ok) return { ok: true, referencia: resultado.registro.vendaReferencia };
      return { ok: false, erro: Object.values(resultado.campos ?? {})[0] ?? resultado.erro ?? "Não foi possível registrar a venda." };
    },
  };

  return (
    <NovaVenda
      entrega={entrega}
      aoCancelar={() => void fechar()}
      aoRegistrada={() => {
        avisarMudanca(RAIZ_DAS_VENDAS);
        avisarMudanca(RAIZ_DAS_ENCOMENDAS);
        void fechar({ forcar: true });
      }}
    />
  );
}
