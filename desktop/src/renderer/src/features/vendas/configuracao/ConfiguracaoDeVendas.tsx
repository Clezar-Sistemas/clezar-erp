import { useEffect, useState } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/campos";
import { Campo } from "@/shared/ui/Campo";
import { Carregando } from "@/shared/ui/Estados";
import type { IdentificacaoNoAviso } from "@/shared/pdv/saldo";
import { useNotificar } from "@/shared/ui/Toasts";
import { obterConfiguracaoDeVendas, salvarConfiguracaoDeVendas, type ConfiguracaoDeVendas as Configuracao } from "../registros/api";

function Opcao({ rotulo, ajuda, marcada, aoMudar }: { rotulo: string; ajuda: string; marcada: boolean; aoMudar: (v: boolean) => void }) {
  return (
    <label className="flex items-start gap-3 text-sm">
      <input type="checkbox" className="mt-1" checked={marcada} onChange={(e) => aoMudar(e.target.checked)} />
      <span>
        <span className="font-medium">{rotulo}</span>
        <span className="block text-suave">{ajuda}</span>
      </span>
    </label>
  );
}

const IDENTIFICACOES: { valor: IdentificacaoNoAviso; rotulo: string }[] = [
  { valor: "Referencia", rotulo: "Referência" },
  { valor: "Descricao", rotulo: "Descrição" },
  { valor: "Nenhuma", rotulo: "Nenhum (aparece “Produto”)" },
];

/** As escolhas da empresa para vender: o que fazer com venda sem saldo, o alerta de prazo das encomendas e as mensagens de WhatsApp. */
export function ConfiguracaoDeVendas({ aoSalvar }: { aoSalvar?: () => void } = {}) {
  const notificar = useNotificar();
  const [original, setOriginal] = useState<Configuracao | null>(null);
  const [permitir, setPermitir] = useState(false);
  const [avisar, setAvisar] = useState(true);
  const [destacar, setDestacar] = useState(true);
  const [identificacao, setIdentificacao] = useState<IdentificacaoNoAviso>("Referencia");
  const [dias, setDias] = useState("3");
  const [parcial, setParcial] = useState("");
  const [concluida, setConcluida] = useState("");
  const [salvando, setSalvando] = useState(false);

  function aplicar(c: Configuracao) {
    setOriginal(c);
    setPermitir(c.permitirVendaSemEstoque);
    setAvisar(c.avisarVendaSemEstoque);
    setDestacar(c.destacarTamanhosSemEstoque);
    setIdentificacao(c.identificacaoNoAviso ?? "Referencia");
    setDias(String(Number(c.diasDeAlertaDeEncomenda)));
    setParcial(c.mensagemDeEncomendaParcial);
    setConcluida(c.mensagemDeEncomendaConcluida);
  }

  useEffect(() => {
    let atual = true;
    void obterConfiguracaoDeVendas().then((c) => {
      if (!atual) return;
      if (c) aplicar(c);
      else notificar({ tipo: "erro", texto: "Não foi possível carregar a configuração. Feche e abra a tela para tentar de novo." });
    });
    return () => {
      atual = false;
    };
  }, [notificar]);

  const diasNumero = /^\d{1,2}$/.test(dias) ? Number(dias) : Number.NaN;
  const motivoDeNaoSalvar = Number.isNaN(diasNumero) || diasNumero > 60 ? "O alerta vai de 0 a 60 dias." : undefined;

  async function salvar() {
    if (motivoDeNaoSalvar || salvando) return;
    setSalvando(true);
    try {
      const resultado = await salvarConfiguracaoDeVendas({
        permitirVendaSemEstoque: permitir,
        avisarVendaSemEstoque: avisar,
        destacarTamanhosSemEstoque: destacar,
        identificacaoNoAviso: identificacao,
        diasDeAlertaDeEncomenda: diasNumero,
        mensagemDeEncomendaParcial: parcial.trim() || null,
        mensagemDeEncomendaConcluida: concluida.trim() || null,
      });
      if (resultado.ok) {
        aplicar(resultado.registro);
        notificar({ tipo: "sucesso", texto: "Configuração salva." });
        aoSalvar?.();
        return;
      }
      const primeiroCampo = Object.values(resultado.campos ?? {})[0];
      notificar({ tipo: "erro", texto: primeiroCampo ?? resultado.erro ?? "Não foi possível salvar a configuração." });
    } finally {
      setSalvando(false);
    }
  }

  if (!original) return <Carregando rotulo="Carregando a configuração" linhas={5} />;

  return (
    <form
      className="flex flex-col gap-6"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void salvar();
      }}
    >
      <p className="text-sm text-suave">Valem para a empresa toda: vendas, fichas e encomendas.</p>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-sm font-medium">Venda sem estoque</legend>
        <Opcao rotulo="Permitir vender mais do que há em saldo" ajuda="O saldo fica negativo. Desligado, a venda sem saldo é recusada." marcada={permitir} aoMudar={setPermitir} />
        <Opcao rotulo="Avisar na venda quando faltar saldo" ajuda="Mostra um aviso no PDV quando o carrinho passa do saldo." marcada={avisar} aoMudar={setAvisar} />
        <fieldset className="ml-7 flex flex-wrap gap-x-5 gap-y-1 text-sm" disabled={!avisar}>
          <legend className="mb-1 text-suave">No aviso, identificar o produto por</legend>
          {IDENTIFICACOES.map((i) => (
            <label key={i.valor} className="flex items-center gap-2">
              <input type="radio" name="identificacao-no-aviso" checked={identificacao === i.valor} onChange={() => setIdentificacao(i.valor)} />
              {i.rotulo}
            </label>
          ))}
        </fieldset>
        <Opcao rotulo="Destacar os tamanhos sem saldo" ajuda="Pinta de vermelho o tamanho sem saldo na escolha das quantidades." marcada={destacar} aoMudar={setDestacar} />
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-sm font-medium">Encomendas</legend>
        <Campo rotulo="Dias antes da entrega para marcar como próxima do prazo" className="flex max-w-xs flex-col gap-1.5">
          {(id) => <Input id={id} inputMode="numeric" className="text-right tabular-nums" value={dias} onChange={(e) => setDias(e.target.value.replace(/\D/g, "").slice(0, 2))} />}
        </Campo>
        <Campo rotulo="Mensagem de WhatsApp: encomenda parcialmente pronta">{(id) => <Input id={id} maxLength={500} value={parcial} onChange={(e) => setParcial(e.target.value)} />}</Campo>
        <Campo rotulo="Mensagem de WhatsApp: encomenda pronta">{(id) => <Input id={id} maxLength={500} value={concluida} onChange={(e) => setConcluida(e.target.value)} />}</Campo>
        <p className="text-xs text-suave">Use {"{cliente}"} e {"{referencia}"} onde quiser o nome do cliente e o número da encomenda. Vazio volta ao texto padrão.</p>
      </fieldset>

      <div className="flex justify-end">
        <Button type="submit" motivoDesabilitado={salvando ? "Salvando..." : motivoDeNaoSalvar}>
          {salvando ? "Salvando..." : "Salvar"}
        </Button>
      </div>
    </form>
  );
}
