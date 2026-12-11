import { useCallback, useEffect, useState } from "react";
import { baixarArquivo } from "@/shared/lib/baixar";
import { montarCsv } from "@/shared/lib/exportar";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/campos";
import { useNotificarSeHouver } from "@/shared/ui/Toasts";
import { carregarEspelhos, excluirEspelho, salvarEspelho } from "./api";
import { FolhaDoDocumento, type DocumentoImpresso } from "./documento";
import { EditorDoEspelho } from "./EditorDoEspelho";
import { comAFolhaMontada } from "./enviar";
import { aplicarEspelho, escolherEspelho, ESPELHO_DO_SISTEMA, estiloDaFolha, gravarUltimoEspelho, lerUltimoEspelho, papelDe, type Espelho } from "./espelho";
import { linhasDoDocumento, montarXlsx } from "./planilha";

/** A pré-visualização desenha só o começo de listas longas, para não travar; o que se imprime ou exporta vai inteiro. */
const LINHAS_NA_PREVIA = 200;
const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5];

/**
 * A folha como vai sair, com a escolha e o ajuste do espelho ao lado. Serve à impressão de um documento (`comSaida`) e ao
 * cadastro de espelhos, que usa um documento de exemplo.
 */
export function Bancada({ documento, comSaida = false }: { documento: DocumentoImpresso; comSaida?: boolean }) {
  const notificar = useNotificarSeHouver();
  const [espelhos, setEspelhos] = useState<Espelho[]>([]);
  const [escolhido, setEscolhido] = useState<Espelho>(ESPELHO_DO_SISTEMA);
  const [config, setConfig] = useState(ESPELHO_DO_SISTEMA.config);
  const [nome, setNome] = useState("");
  const [ajustando, setAjustando] = useState(!comSaida);
  const [empresa, setEmpresa] = useState("");
  const [zoom, setZoom] = useState(2);
  const [ocupado, setOcupado] = useState(false);
  const { tipo } = documento;

  const escolher = useCallback((e: Espelho) => {
    setEscolhido(e);
    setConfig(e.config);
    setNome(e.id ? e.nome : "");
  }, []);

  /** `abrir` diz qual fica escolhido depois de carregar; sem ele, vale o padrão ou o último visto. */
  const carregar = useCallback(
    async (abrir?: string) => {
      try {
        const lista = await carregarEspelhos(tipo);
        setEspelhos(lista);
        escolher(lista.find((e) => e.id === abrir) ?? escolherEspelho(lista, lerUltimoEspelho(tipo)));
      } catch {
        notificar({ tipo: "erro", texto: "Não foi possível carregar os espelhos. Vale o do sistema." });
      }
    },
    [tipo, escolher, notificar],
  );

  useEffect(() => {
    escolher(ESPELHO_DO_SISTEMA);
    setEspelhos([]);
    void carregar();
  }, [carregar, escolher]);

  useEffect(() => {
    void window.clezar.sessao.estado().then((s) => setEmpresa(s.empresas.find((e) => e.id === s.empresaAtivaId)?.nome ?? ""));
  }, []);

  async function ocupar(acao: () => Promise<void>) {
    setOcupado(true);
    try {
      await acao();
    } catch {
      notificar({ tipo: "erro", texto: "Não foi possível concluir." });
    } finally {
      setOcupado(false);
    }
  }

  const enviar = (acao: "imprimir" | "pdf") =>
    ocupar(async () => {
      const resultado = await comAFolhaMontada(documento, empresa, config, () => (acao === "pdf" ? window.clezar.impressao.salvarPdf(documento.titulo) : window.clezar.impressao.imprimir()));
      if (resultado.ok) notificar({ tipo: "sucesso", texto: acao === "pdf" ? "PDF salvo." : "Enviado para a impressora." });
      else if (!resultado.cancelado) notificar({ tipo: "erro", texto: resultado.erro ?? "Não foi possível imprimir." });
    });

  const nomeDoArquivo = documento.titulo.replace(/[<>:"/\\|?*]+/g, " ").trim() || "documento";
  const paraPlanilha = () => linhasDoDocumento(aplicarEspelho(documento, config));

  const gravar = (espelho: Espelho, texto: string) =>
    ocupar(async () => {
      const resultado = await salvarEspelho(tipo, espelho);
      if (!resultado.ok) {
        notificar({ tipo: "erro", texto: resultado.erro });
        return;
      }
      gravarUltimoEspelho(tipo, resultado.id);
      notificar({ tipo: "sucesso", texto });
      await carregar(resultado.id);
    });

  const excluir = () =>
    ocupar(async () => {
      if (!(await excluirEspelho(escolhido.id))) {
        notificar({ tipo: "erro", texto: "Não foi possível excluir o espelho." });
        return;
      }
      notificar({ tipo: "sucesso", texto: `Espelho ${escolhido.nome} excluído.` });
      await carregar();
    });

  const papel = papelDe(config);
  const escala = ZOOMS[zoom]!;
  const cortado = documento.linhas.length > LINHAS_NA_PREVIA;
  const semNome = nome.trim() ? undefined : "Dê um nome ao espelho.";

  return (
    <div className="flex min-h-0 flex-1">
      <aside aria-label="Espelhos de impressão" className="flex w-80 shrink-0 flex-col gap-3 overflow-y-auto border-r border-borda p-4">
        <ul className="flex flex-col gap-1" aria-label="Espelhos">
          {[ESPELHO_DO_SISTEMA, ...espelhos].map((e) => (
            <li key={e.id}>
              <button
                type="button"
                aria-pressed={escolhido.id === e.id}
                className={cn("flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-sm hover:bg-realce", escolhido.id === e.id && "bg-realce font-semibold")}
                onClick={() => {
                  gravarUltimoEspelho(tipo, e.id);
                  escolher(e);
                }}
              >
                <span className="truncate">{e.nome}</span>
                {e.padrao && <span className="shrink-0 text-xs font-normal text-suave">padrão</span>}
              </button>
            </li>
          ))}
        </ul>

        <Button type="button" variante="contorno" aria-expanded={ajustando} onClick={() => setAjustando((a) => !a)}>
          {ajustando ? "Fechar ajustes" : "Configurar espelho"}
        </Button>

        {ajustando && (
          <>
            <EditorDoEspelho config={config} aoMudar={setConfig} documento={documento} />
            <label className="flex flex-col gap-1.5 text-sm">
              Nome do espelho
              <Input value={nome} maxLength={100} onChange={(e) => setNome(e.target.value)} />
            </label>
            <div className="flex flex-wrap gap-2">
              {escolhido.id && (
                <Button type="button" motivoDesabilitado={semNome} disabled={ocupado} onClick={() => void gravar({ ...escolhido, nome: nome.trim(), config }, "Espelho salvo.")}>
                  Salvar
                </Button>
              )}
              <Button type="button" variante="contorno" motivoDesabilitado={semNome} disabled={ocupado} onClick={() => void gravar({ ...ESPELHO_DO_SISTEMA, nome: nome.trim(), config }, "Espelho criado.")}>
                Salvar como novo
              </Button>
              {escolhido.id && (
                <>
                  <Button type="button" variante="contorno" disabled={ocupado} onClick={() => void gravar({ ...escolhido, padrao: !escolhido.padrao }, escolhido.padrao ? "Agora abre o último visto." : `${escolhido.nome} é o padrão.`)}>
                    {escolhido.padrao ? "Tirar do padrão" : "Usar como padrão"}
                  </Button>
                  <Button type="button" variante="contorno" disabled={ocupado} onClick={() => void excluir()}>
                    Excluir
                  </Button>
                </>
              )}
            </div>
          </>
        )}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex flex-wrap items-center gap-2 border-b border-borda px-4 py-2">
          <Button type="button" variante="contorno" tamanho="pequeno" aria-label="Diminuir o zoom" disabled={zoom === 0} onClick={() => setZoom((z) => z - 1)}>
            −
          </Button>
          <span className="w-12 text-center text-sm tabular-nums">{Math.round(escala * 100)}%</span>
          <Button type="button" variante="contorno" tamanho="pequeno" aria-label="Aumentar o zoom" disabled={zoom === ZOOMS.length - 1} onClick={() => setZoom((z) => z + 1)}>
            +
          </Button>
          {comSaida && (
            <div className="ml-auto flex flex-wrap gap-2">
              <Button type="button" variante="contorno" onClick={() => baixarArquivo(`${nomeDoArquivo}.xlsx`, montarXlsx(paraPlanilha()), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")}>
                Excel
              </Button>
              <Button type="button" variante="contorno" onClick={() => baixarArquivo(`${nomeDoArquivo}.csv`, montarCsv(paraPlanilha()), "text/csv;charset=utf-8")}>
                CSV
              </Button>
              <Button type="button" variante="contorno" disabled={ocupado} onClick={() => void enviar("pdf")}>
                Salvar PDF
              </Button>
              <Button type="button" disabled={ocupado} onClick={() => void enviar("imprimir")}>
                Imprimir
              </Button>
            </div>
          )}
        </div>
        <div className="min-h-0 flex-1 overflow-auto bg-fundo-suave p-6">
          <style>{estiloDaFolha(config)}</style>
          <div
            role="region"
            aria-label="Pré-visualização"
            className="mx-auto shadow-lg"
            style={{ background: "white", width: `${papel.largura}mm`, minHeight: papel.altura ? `${papel.altura}mm` : undefined, padding: `${config.margem}mm`, zoom: escala }}
          >
            <FolhaDoDocumento documento={cortado ? { ...documento, linhas: documento.linhas.slice(0, LINHAS_NA_PREVIA) } : documento} empresa={empresa} config={config} />
          </div>
          {cortado && (
            <p className="mt-3 text-center text-xs text-suave">
              Mostrando {LINHAS_NA_PREVIA} de {documento.linhas.length} linhas. A impressão e os arquivos levam todas.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
