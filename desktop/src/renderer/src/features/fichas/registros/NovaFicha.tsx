import { useEffect, useMemo, useState } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/campos";
import { Combobox } from "@/shared/ui/combobox";
import { Campo } from "@/shared/ui/Campo";
import { useNotificar } from "@/shared/ui/Toasts";
import { formatarCentavos } from "@/shared/inputs/dinheiro";
import { useOpcoesDoCadastro } from "@/shared/form/useOpcoesDoCadastro";
import { BuscaDeProdutos } from "@/shared/pdv/BuscaDeProdutos";
import type { ProdutoParaPdv } from "@/shared/pdv/tipos";
import { buscarProdutosParaFicha, carregarRevendedoresParaFicha, obterConfiguracaoParaFicha, registrarFicha, type ConfiguracaoDeVendas } from "./api";
import { CarrinhoDaFicha } from "./CarrinhoDaFicha";
import { adicionarAFicha, comissaoDoTexto, montarPedidoDeFicha, totalDaFicha, type LinhaDaFicha } from "./valores";

/** "aaaa-mm-dd" de hoje, no relógio do computador (o formato do campo de data). */
function hojeEmTexto(agora = new Date()): string {
  const dois = (n: number) => String(n).padStart(2, "0");
  return `${agora.getFullYear()}-${dois(agora.getMonth() + 1)}-${dois(agora.getDate())}`;
}

/**
 * Enviar uma ficha ao revendedor: a busca de produtos e as quantidades por tamanho são as do PDV; o preço é o de atacado, copiado ao
 * enviar. O servidor é a palavra final: saldo e dados são conferidos lá.
 */
export function NovaFicha({ aoRegistrada }: { aoRegistrada: () => void }) {
  const notificar = useNotificar();
  const [configuracao, setConfiguracao] = useState<ConfiguracaoDeVendas | null>(null);
  const [revendedorId, setRevendedorId] = useState("");
  const [data, setData] = useState(hojeEmTexto());
  const [prazo, setPrazo] = useState("");
  const [comissao, setComissao] = useState("0");
  const [observacao, setObservacao] = useState("");
  const [carrinho, setCarrinho] = useState<LinhaDaFicha[]>([]);
  const [salvando, setSalvando] = useState(false);

  const revendedores = useOpcoesDoCadastro(carregarRevendedoresParaFicha, "", null, "fichas/revendedores", "os revendedores");

  useEffect(() => {
    let atual = true;
    void obterConfiguracaoParaFicha().then((c) => atual && setConfiguracao(c));
    return () => {
      atual = false;
    };
  }, []);

  const { pecas, valor } = useMemo(() => totalDaFicha(carrinho), [carrinho]);
  const semSaldo = carrinho.filter((l) => l.quantidade > l.saldo);

  const motivoDeNaoEnviar = revendedorId === "" ? "Escolha o revendedor."
    : data === "" ? "Informe a data de envio."
    : prazo !== "" && prazo < data ? "O prazo de acerto não pode ser antes do envio."
    : Number.isNaN(comissaoDoTexto(comissao)) ? "A comissão vai de 0 a 100%, com até 2 casas."
    : carrinho.length === 0 ? "Adicione ao menos uma peça."
    : carrinho.some((l) => l.quantidade <= 0) ? "Há item sem quantidade."
    : undefined;

  async function enviar() {
    if (motivoDeNaoEnviar || salvando) return;
    setSalvando(true);
    try {
      const resultado = await registrarFicha(montarPedidoDeFicha({ revendedorId, dataDeEnvio: data, prazoDeAcerto: prazo, comissao, carrinho, observacao }));
      if (resultado.ok) {
        notificar({ tipo: "sucesso", texto: `${resultado.registro.referencia} enviada.` });
        aoRegistrada();
        return;
      }
      const primeiroCampo = Object.values(resultado.campos ?? {})[0];
      notificar({ tipo: "erro", texto: primeiroCampo ?? resultado.erro ?? "Não foi possível enviar a ficha." });
    } finally {
      setSalvando(false);
    }
  }

  return (
    <form
      className="mx-auto flex max-w-5xl flex-col gap-5 p-6"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void enviar();
      }}
    >
      <header className="flex flex-col gap-1">
        <h1 className="text-lg font-semibold">Nova ficha</h1>
        <p className="text-sm text-suave">As peças saem do estoque e ficam com o revendedor até o acerto. O preço é o de atacado do dia.</p>
      </header>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
        <Campo rotulo="Revendedor" className="flex flex-col gap-1.5 sm:col-span-2">
          {(id) => <Combobox id={id} valor={revendedorId} aoMudar={setRevendedorId} opcoes={revendedores.opcoes} digitavel somenteDaLista vazioSemTexto />}
        </Campo>
        <Campo rotulo="Data de envio">{(id) => <Input id={id} type="date" value={data} onChange={(e) => setData(e.target.value)} />}</Campo>
        <Campo rotulo="Prazo de acerto (opcional)">{(id) => <Input id={id} type="date" value={prazo} onChange={(e) => setPrazo(e.target.value)} />}</Campo>
      </div>

      <BuscaDeProdutos tipoDePreco="Atacado" destacarSemSaldo={configuracao?.destacarTamanhosSemEstoque ?? true} buscar={buscarProdutosParaFicha} aoAdicionar={(produto: ProdutoParaPdv, quantidades) => setCarrinho((c) => adicionarAFicha(c, produto, quantidades))} />

      <CarrinhoDaFicha linhas={carrinho} aoMudar={setCarrinho} destacarSemSaldo={configuracao?.destacarTamanhosSemEstoque ?? true} />

      {(configuracao?.avisarVendaSemEstoque ?? true) && semSaldo.length > 0 && (
        <p role="alert" className="rounded-padrao bg-alerta-suave px-3 py-2 text-sm text-alerta">
          Há peça acima do saldo ({semSaldo.map((l) => `${l.referencia} ${l.tamanho}`).join(", ")}): {configuracao?.permitirVendaSemEstoque ? "o estoque fica negativo." : "o servidor vai recusar a ficha."}
        </p>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Campo rotulo="Comissão do revendedor (%)">
          {(id) => <Input id={id} inputMode="decimal" autoComplete="off" className="text-right tabular-nums" value={comissao} onFocus={(e) => e.currentTarget.select()} onChange={(e) => setComissao(e.target.value.replace(/[^\d,.]/g, "").slice(0, 6))} />}
        </Campo>
        <Campo rotulo="Observação (opcional)">{(id) => <Input id={id} maxLength={1000} value={observacao} onChange={(e) => setObservacao(e.target.value)} />}</Campo>
        <dl className="flex flex-col justify-end gap-0.5 text-right">
          <dt className="text-xs text-suave">{pecas} {pecas === 1 ? "peça" : "peças"} · Valor no atacado</dt>
          <dd className="text-xl font-semibold tabular-nums">{formatarCentavos(valor)}</dd>
        </dl>
      </div>

      <div className="flex justify-end">
        <Button type="submit" motivoDesabilitado={salvando ? "Enviando..." : motivoDeNaoEnviar} lado="acima" dica="fim">
          {salvando ? "Enviando..." : "Enviar ficha"}
        </Button>
      </div>
    </form>
  );
}
