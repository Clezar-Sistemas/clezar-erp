import { useRef, useState } from "react";
import { Button } from "@/shared/ui/button";
import { Selo } from "@/shared/ui/selo";
import { useNotificar } from "@/shared/ui/Toasts";
import { avisarMudanca } from "@/shared/lib/mudancas";
import { enviarPlanilha, type ResultadoDaImportacao } from "./api";
import { linhasComErro, MAXIMO_DE_BYTES, MAXIMO_DE_LINHAS, modeloDeImportacao, paraBase64, relatorioDeErrosEmCsv } from "./valores";
import { VoltarDoDesvio } from "@/shared/ui/VoltarDoDesvio";

/** Baixa um texto como arquivo (o navegador do Electron abre o diálogo de salvar). */
function baixar(nome: string, texto: string) {
  const url = URL.createObjectURL(new Blob([texto], { type: "text/csv;charset=utf-8" }));
  const ancora = document.createElement("a");
  ancora.href = url;
  ancora.download = nome;
  ancora.click();
  URL.revokeObjectURL(url);
}

/**
 * Importar produtos por planilha. O caminho é em duas etapas: **conferir** (o servidor valida tudo e não grava nada) e só então
 * **importar**, liberado quando a conferência não achou erro. Se o arquivo muda, a conferência vale de novo.
 */
export function ImportarProdutos() {
  const notificar = useNotificar();
  const campoDeArquivo = useRef<HTMLInputElement>(null);
  const [arquivo, setArquivo] = useState<{ nome: string; base64: string } | null>(null);
  const [conferencia, setConferencia] = useState<ResultadoDaImportacao | null>(null);
  const [importado, setImportado] = useState<ResultadoDaImportacao | null>(null);
  const [enviando, setEnviando] = useState<"conferindo" | "importando" | null>(null);

  async function escolher(arquivoEscolhido: File | undefined) {
    setConferencia(null);
    setImportado(null);
    if (!arquivoEscolhido) {
      setArquivo(null);
      return;
    }
    if (arquivoEscolhido.size > MAXIMO_DE_BYTES) {
      setArquivo(null);
      notificar({ tipo: "erro", texto: `O arquivo passa de ${MAXIMO_DE_BYTES / (1024 * 1024)} MB.` });
      return;
    }
    setArquivo({ nome: arquivoEscolhido.name, base64: paraBase64(new Uint8Array(await arquivoEscolhido.arrayBuffer())) });
  }

  async function enviar(apenasValidar: boolean) {
    if (!arquivo || enviando) return;
    setEnviando(apenasValidar ? "conferindo" : "importando");
    try {
      const resposta = await enviarPlanilha(arquivo.nome, arquivo.base64, apenasValidar);
      if (!resposta.ok) {
        notificar({ tipo: "erro", texto: resposta.erro });
        return;
      }
      if (apenasValidar) {
        setConferencia(resposta.resultado);
        return;
      }
      setImportado(resposta.resultado);
      if (resposta.resultado.aplicada) {
        notificar({ tipo: "sucesso", texto: `${Number(resposta.resultado.importados)} produtos importados.` });
        for (const raiz of ["estoque/produtos", "estoque/marcas", "estoque/categorias", "estoque/colecoes", "estoque/composicoes"]) avisarMudanca(raiz);
      } else {
        // Entre conferir e importar algo mudou (outra pessoa cadastrou a mesma referência, por exemplo): o relatório novo vale.
        setConferencia(resposta.resultado);
        notificar({ tipo: "erro", texto: "A planilha não pôde ser importada: veja os problemas abaixo. Nada foi gravado." });
      }
    } finally {
      setEnviando(null);
    }
  }

  const relatorio = importado?.aplicada ? importado : conferencia;
  const erros = relatorio?.erros ?? [];
  const comErro = erros.length > 0;
  const motivoDeNaoImportar = !arquivo ? "Escolha a planilha." : !conferencia ? "Confira a planilha primeiro." : comErro ? "Corrija os problemas e confira de novo." : importado?.aplicada ? "Esta planilha já foi importada." : undefined;

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6 p-6">
      <header className="flex items-start gap-2">
        <VoltarDoDesvio />
        <div className="flex flex-col gap-1">
          <h1 className="text-lg font-semibold">Importar produtos</h1>
          <p className="text-sm text-suave">Cadastre vários produtos de uma vez por planilha (CSV ou Excel, até {MAXIMO_DE_LINHAS} linhas). Primeiro se confere tudo; só se não houver nenhum problema é que se importa.</p>
        </div>
      </header>

      <section aria-label="Como preencher" className="flex flex-col gap-2 rounded-padrao border border-borda p-4 text-sm">
        <p>
          <span className="font-medium">Obrigatórias:</span> nome, marca, grade, preco_varejo e preco_atacado. <span className="font-medium">Opcionais:</span> referencia (vazia, o sistema gera), categoria, colecao, composicao, fechado (sim ou não), custo e uma coluna estoque_&lt;tamanho&gt; por tamanho da grade.
        </p>
        <p className="text-suave">Marca, categoria, coleção e composição que ainda não existem são criadas. A grade precisa estar cadastrada. Referência que já existe é recusada: a importação só cria produtos novos.</p>
        <div>
          <Button type="button" variante="contorno" tamanho="pequeno" onClick={() => baixar("modelo-de-produtos.csv", modeloDeImportacao())}>
            Baixar a planilha modelo
          </Button>
        </div>
      </section>

      <section aria-label="Planilha" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <input ref={campoDeArquivo} type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" aria-label="Planilha de produtos" className="text-sm" onChange={(e) => void escolher(e.target.files?.[0])} />
        </div>
        <div className="flex flex-wrap gap-3">
          <Button type="button" variante="contorno" motivoDesabilitado={!arquivo ? "Escolha a planilha." : enviando === "conferindo" ? "Conferindo..." : enviando ? "Aguarde..." : undefined} onClick={() => void enviar(true)}>
            {enviando === "conferindo" ? "Conferindo..." : "Conferir"}
          </Button>
          <Button type="button" motivoDesabilitado={enviando === "importando" ? "Importando..." : enviando ? "Aguarde..." : motivoDeNaoImportar} onClick={() => void enviar(false)}>
            {enviando === "importando" ? "Importando..." : conferencia && !comErro && !importado?.aplicada ? `Importar ${Number(conferencia.importados)} produtos` : "Importar"}
          </Button>
        </div>
      </section>

      {relatorio && (
        <section aria-label="Resultado" className="flex flex-col gap-4">
          <dl className="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-3">
            <Resumo rotulo="Linhas na planilha" valor={Number(relatorio.linhas)} />
            <Resumo rotulo={relatorio.aplicada ? "Importados" : "Prontos para importar"} valor={Number(relatorio.importados)} />
            <Resumo rotulo="Linhas com problema" valor={linhasComErro(erros)} perigo={comErro} />
          </dl>

          {relatorio.aplicada ? (
            <p className="rounded-padrao bg-sucesso-suave px-3 py-2 text-sm text-sucesso">
              Importação concluída.
              {criadosEmTexto(relatorio)}
            </p>
          ) : comErro ? (
            <p role="alert" className="rounded-padrao bg-perigo-suave px-3 py-2 text-sm text-perigo">
              Nada foi gravado: há {erros.length} {erros.length === 1 ? "problema" : "problemas"} a corrigir. Corrija a planilha e confira de novo.
            </p>
          ) : (
            <p className="rounded-padrao bg-fundo-suave px-3 py-2 text-sm">
              <Selo tom="sucesso">Tudo certo</Selo> <span className="ml-2">Nenhum problema. {criadosEmTexto(relatorio, "Serão criadas")}Clique em Importar para gravar.</span>
            </p>
          )}

          {comErro && (
            <div className="flex flex-col gap-2">
              <div className="overflow-x-auto rounded-xl border border-borda">
                <table className="w-full border-collapse text-sm">
                  <caption className="sr-only">Problemas da planilha</caption>
                  <thead className="text-left text-xs text-suave">
                    <tr>
                      <th scope="col" className="w-24 px-3 py-2 font-normal">Linha</th>
                      <th scope="col" className="w-48 px-3 py-2 font-normal">Coluna</th>
                      <th scope="col" className="px-3 py-2 font-normal">Problema</th>
                    </tr>
                  </thead>
                  <tbody>
                    {erros.map((e, i) => (
                      <tr key={`${e.linha}-${e.coluna}-${i}`} className="border-t border-borda">
                        <td className="px-3 py-1.5 tabular-nums">{Number(e.linha) > 0 ? Number(e.linha) : "Arquivo"}</td>
                        <td className="px-3 py-1.5">{e.coluna ?? "—"}</td>
                        <td className="px-3 py-1.5">{e.mensagem}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div>
                <Button type="button" variante="contorno" tamanho="pequeno" onClick={() => baixar("problemas-da-importacao.csv", relatorioDeErrosEmCsv(erros))}>
                  Baixar a lista de problemas
                </Button>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function Resumo({ rotulo, valor, perigo }: { rotulo: string; valor: number; perigo?: boolean }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-padrao border border-borda bg-cartao px-4 py-3">
      <dt className="text-xs text-suave">{rotulo}</dt>
      <dd className={perigo ? "text-lg font-semibold tabular-nums text-perigo" : "text-lg font-semibold tabular-nums"}>{valor}</dd>
    </div>
  );
}

/** O que a importação criou além dos produtos ("2 marcas, 1 categoria."), ou nada se não criou. */
function criadosEmTexto(r: ResultadoDaImportacao, prefixo = "Foram criadas"): string {
  const c = r.criados;
  const partes = [
    [Number(c.marcas), "marca", "marcas"],
    [Number(c.categorias), "categoria", "categorias"],
    [Number(c.colecoes), "coleção", "coleções"],
    [Number(c.composicoes), "composição", "composições"],
  ].filter(([n]) => (n as number) > 0).map(([n, um, varios]) => `${n} ${n === 1 ? um : varios}`);
  return partes.length > 0 ? ` ${prefixo}: ${partes.join(", ")}. ` : " ";
}
