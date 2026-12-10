import { useEffect, useState } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/campos";
import { Campo } from "@/shared/ui/Campo";
import { Carregando } from "@/shared/ui/Estados";
import { useNotificar } from "@/shared/ui/Toasts";
import { obterParametrosDeEncomendas, salvarParametrosDeEncomendas, type ParametrosDeEncomendas } from "./api";

/** As escolhas da empresa para as encomendas: quando marcar "perto do prazo" e as mensagens de WhatsApp. */
export function ConfiguracaoDeEncomendas({ aoSalvar }: { aoSalvar?: () => void } = {}) {
  const notificar = useNotificar();
  const [original, setOriginal] = useState<ParametrosDeEncomendas | null>(null);
  const [dias, setDias] = useState("3");
  const [parcial, setParcial] = useState("");
  const [concluida, setConcluida] = useState("");
  const [salvando, setSalvando] = useState(false);

  function aplicar(c: ParametrosDeEncomendas) {
    setOriginal(c);
    setDias(String(Number(c.diasDeAlertaDeEncomenda)));
    setParcial(c.mensagemDeEncomendaParcial);
    setConcluida(c.mensagemDeEncomendaConcluida);
  }

  useEffect(() => {
    let atual = true;
    void obterParametrosDeEncomendas().then((c) => {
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
    if (!original || motivoDeNaoSalvar || salvando) return;
    setSalvando(true);
    try {
      const resultado = await salvarParametrosDeEncomendas({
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
      className="flex flex-col gap-4"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void salvar();
      }}
    >
      <Campo rotulo="Dias antes da entrega para marcar como perto do prazo" className="flex max-w-xs flex-col gap-1.5">
        {(id) => <Input id={id} inputMode="numeric" className="text-right tabular-nums" value={dias} onChange={(e) => setDias(e.target.value.replace(/\D/g, "").slice(0, 2))} />}
      </Campo>
      <Campo rotulo="Mensagem de WhatsApp: encomenda parcialmente pronta">{(id) => <Input id={id} maxLength={500} value={parcial} onChange={(e) => setParcial(e.target.value)} />}</Campo>
      <Campo rotulo="Mensagem de WhatsApp: encomenda pronta">{(id) => <Input id={id} maxLength={500} value={concluida} onChange={(e) => setConcluida(e.target.value)} />}</Campo>
      <p className="text-xs text-suave">Use {"{cliente}"} e {"{referencia}"} onde quiser o nome do cliente e o número da encomenda. Vazio volta ao texto padrão.</p>

      <div className="flex justify-end">
        <Button type="submit" motivoDesabilitado={salvando ? "Salvando..." : motivoDeNaoSalvar}>
          {salvando ? "Salvando..." : "Salvar"}
        </Button>
      </div>
    </form>
  );
}
