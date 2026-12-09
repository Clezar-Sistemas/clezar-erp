import { useState } from "react";
import { Button } from "@/shared/ui/button";
import { Campo } from "@/shared/ui/Campo";
import { useNotificar } from "@/shared/ui/Toasts";
import { DicaDeAjuda } from "@/shared/ui/DicaDeAjuda";
import { VoltarDoDesvio } from "@/shared/ui/VoltarDoDesvio";
import { baixarCsv } from "@/shared/lib/exportar";
import { paraBase64 } from "@/shared/lib/base64";
import { avisarMudanca } from "@/shared/lib/mudancas";
import { enviarCarga, type ResultadoDaCarga } from "./api";
import { CARGAS, linhasDoModelo, type TipoDeCarga } from "./tipos";

const MAXIMO_DE_BYTES = 5 * 1024 * 1024;

/** Traz do controle antigo o que está em aberto. Como na importação de produtos: confere tudo e só então importa. */
export function CargaInicial() {
  const notificar = useNotificar();
  const [tipo, setTipo] = useState<TipoDeCarga>("Clientes");
  const [arquivo, setArquivo] = useState<{ nome: string; base64: string } | null>(null);
  const [resultado, setResultado] = useState<ResultadoDaCarga | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [rodada, setRodada] = useState(0);
  const carga = CARGAS.find((c) => c.tipo === tipo)!;

  function recomecar(novoTipo: TipoDeCarga) {
    setTipo(novoTipo);
    setArquivo(null);
    setResultado(null);
    setRodada((r) => r + 1);
  }

  async function escolher(escolhido: File | undefined) {
    setResultado(null);
    setArquivo(null);
    if (!escolhido) return;
    if (escolhido.size > MAXIMO_DE_BYTES) return notificar({ tipo: "erro", texto: "O arquivo passa de 5 MB." });
    setArquivo({ nome: escolhido.name, base64: paraBase64(new Uint8Array(await escolhido.arrayBuffer())) });
  }

  async function enviar(apenasValidar: boolean) {
    if (!arquivo || enviando) return;
    setEnviando(true);
    try {
      const resposta = await enviarCarga(tipo, arquivo.nome, arquivo.base64, apenasValidar);
      if (!resposta.ok) return notificar({ tipo: "erro", texto: resposta.erro });
      setResultado(resposta.resultado);
      if (resposta.resultado.aplicada) {
        notificar({ tipo: "sucesso", texto: `Importação concluída: ${Number(resposta.resultado.importados)} registro(s).` });
        avisarMudanca("cadastros/clientes");
      } else if (!apenasValidar) notificar({ tipo: "erro", texto: "Nada foi gravado: veja os problemas." });
    } finally {
      setEnviando(false);
    }
  }

  const erros = resultado?.erros ?? [];
  const motivoDeNaoImportar = !arquivo ? "Escolha a planilha." : !resultado ? "Confira a planilha primeiro." : erros.length > 0 ? "Corrija os problemas e confira de novo." : resultado.aplicada ? "Esta planilha já foi importada." : undefined;

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-5 p-6">
      <header className="flex items-center gap-2">
        <VoltarDoDesvio />
        <h1 className="text-lg font-semibold">Carga inicial</h1>
        <DicaDeAjuda texto="Importe na ordem da lista, depois de importar os produtos. Cada planilha entra por inteiro ou não entra. Importar a mesma planilha de contas, fichas ou encomendas duas vezes duplica." />
      </header>

      <Campo rotulo="O que importar" className="flex w-80 flex-col gap-1.5">
        {(id) => (
          <select id={id} className="h-10 rounded-padrao border border-borda bg-campo px-2 text-sm" value={tipo} onChange={(e) => recomecar(e.target.value as TipoDeCarga)}>
            {CARGAS.map((c) => (
              <option key={c.tipo} value={c.tipo}>
                {c.rotulo}
              </option>
            ))}
          </select>
        )}
      </Campo>

      <section aria-label="Como preencher" className="flex flex-col gap-2 rounded-padrao border border-borda p-4 text-sm">
        <p>
          <span className="font-medium">Obrigatórias:</span> {carga.obrigatorias.join(", ")}. <span className="font-medium">Opcionais:</span> {carga.opcionais.join(", ")}.
        </p>
        <p className="text-suave">{carga.aviso}</p>
        <div>
          <Button type="button" variante="contorno" tamanho="pequeno" onClick={() => baixarCsv(`modelo ${carga.rotulo}`, linhasDoModelo(carga))}>
            Baixar a planilha modelo
          </Button>
        </div>
      </section>

      <input key={rodada} type="file" accept=".csv,.xlsx" aria-label="Planilha da carga" className="text-sm" onChange={(e) => void escolher(e.target.files?.[0])} />
      <div className="flex flex-wrap gap-3">
        <Button type="button" variante="contorno" motivoDesabilitado={!arquivo ? "Escolha a planilha." : enviando ? "Aguarde..." : undefined} onClick={() => void enviar(true)}>
          Conferir
        </Button>
        <Button type="button" motivoDesabilitado={enviando ? "Aguarde..." : motivoDeNaoImportar} onClick={() => void enviar(false)}>
          Importar
        </Button>
      </div>

      {resultado && (
        <section aria-label="Resultado" aria-live="polite" className="flex flex-col gap-2 text-sm">
          <p>
            {Number(resultado.linhas)} linha(s); {Number(resultado.importados)} registro(s) {resultado.aplicada ? "importados" : "prontos"}; {erros.length} problema(s).
          </p>
          {erros.length > 0 && (
            <ul className="flex flex-col divide-y divide-borda rounded-xl border border-borda">
              {erros.map((e, i) => (
                <li key={i} className="px-3 py-1.5">
                  Linha {Number(e.linha)}
                  {e.coluna ? `, ${e.coluna}` : ""}: {e.mensagem}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
