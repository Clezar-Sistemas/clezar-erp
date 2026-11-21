import { useState } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/campos";
import { Dialogo } from "@/shared/ui/Dialogo";
import { useNotificar } from "@/shared/ui/Toasts";
import { useNavegacao } from "@/app/navegacao";
import { avisarMudanca } from "@/shared/lib/mudancas";
import { Campo } from "@/features/financeiro/titulos/Campo";
import { hojeEmTexto, RAIZ_DO_TITULO } from "@/features/financeiro/titulos/valores";
import { gerarContasRecorrentes } from "./api";
import { CADASTRO_DE_CONTAS_RECORRENTES } from "./cadastro";

/**
 * "Gerar contas recorrentes", uma operação do módulo: cria as contas a pagar dos meses que ainda não saíram, das contas recorrentes
 * ativas, até o mês escolhido (começa no mês de hoje). Rodar de novo não duplica. Fecha a aba ao terminar.
 */
export function GerarContasRecorrentes() {
  const { fechar } = useNavegacao();
  const notificar = useNotificar();
  const [mes, setMes] = useState(hojeEmTexto().slice(0, 7));
  const [gerando, setGerando] = useState(false);

  async function gerar() {
    if (gerando || mes === "") return;
    setGerando(true);
    try {
      const resultado = await gerarContasRecorrentes(`${mes}-01`);
      if (!resultado.ok) {
        notificar({ tipo: "erro", texto: resultado.erro });
        return;
      }
      const titulosGerados = Number(resultado.geracao.titulosGerados);
      const comFalha = Number(resultado.geracao.comFalha);
      notificar({
        tipo: titulosGerados > 0 ? "sucesso" : "info",
        texto: titulosGerados > 0 ? `${titulosGerados} conta${titulosGerados === 1 ? "" : "s"} a pagar gerada${titulosGerados === 1 ? "" : "s"}.` : "Não havia nada a gerar: as contas deste período já foram geradas.",
      });
      if (comFalha > 0) notificar({ tipo: "aviso", texto: `${comFalha} conta${comFalha === 1 ? "" : "s"} recorrente${comFalha === 1 ? "" : "s"} não pôde ser gerada (confira a categoria e o fornecedor).` });
      avisarMudanca(RAIZ_DO_TITULO.pagar);
      avisarMudanca(CADASTRO_DE_CONTAS_RECORRENTES.raiz);
      void fechar({ forcar: true });
    } finally {
      setGerando(false);
    }
  }

  return (
    <>
      <h1 className="sr-only">Gerar contas recorrentes</h1>
      <Dialogo aberto aoFechar={() => void fechar({ forcar: true })} titulo="Gerar contas recorrentes" largura="max-w-md">
        <form
          className="flex flex-col gap-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void gerar();
          }}
        >
          <p className="text-sm text-suave">Cria as contas a pagar de cada conta recorrente ativa, dos meses que ainda não foram geradas, até o mês escolhido.</p>
          <Campo rotulo="Até o mês de">{(id) => <Input id={id} type="month" data-foco-inicial value={mes} onChange={(e) => setMes(e.target.value)} />}</Campo>
          <div className="flex justify-end gap-3">
            <Button type="button" variante="fantasma" onClick={() => void fechar({ forcar: true })}>
              Cancelar
            </Button>
            <Button type="submit" motivoDesabilitado={gerando ? "Gerando..." : mes === "" ? "Escolha o mês." : undefined}>
              {gerando ? "Gerando..." : "Gerar"}
            </Button>
          </div>
        </form>
      </Dialogo>
    </>
  );
}
