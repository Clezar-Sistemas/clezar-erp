import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { AbasEmPilula } from "@/shared/ui/AbasEmPilula";
import { Divisor, useLarguraAjustavel } from "@/shared/ui/Divisor";
import { Carregando } from "@/shared/ui/Estados";
import { MenuDeAcoes } from "@/shared/ui/MenuDeAcoes";
import { useNotificar } from "@/shared/ui/Toasts";
import { obterDadosDoCatalogo, obterModelo } from "../api";
import { CADASTRO_DE_MODELOS } from "../cadastro";
import { corDaCategoria } from "../cores";
import { FontesDoModelo } from "../fontes";
import { lerDocumento, papelDe, type Contexto, type DadosDoCatalogo, type Documento, type Pagina } from "../modelo";
import { MODELO_PADRAO } from "../modeloPadrao";
import { categoriaDaPagina, dadosDeExemplo, paginar, secaoDe, tamanhosDoCatalogo } from "../paginar";
import { tratarAtalho } from "./atalhos";
import { BarraSuperior, type Vista } from "./BarraSuperior";
import { Canvas } from "./canvas/Canvas";
import type { Gestos } from "./canvas/useGestos";
import { useZoom } from "./canvas/useZoom";
import { CARTAO, tamanhoDaSuperficie } from "./documento";
import { Icone } from "./icones";
import { Ferramentas } from "./Ferramentas";
import { itensDoMenu } from "./menu";
import { Paginas } from "./Paginas";
import { Camadas } from "./paineis/Camadas";
import { Propriedades } from "./paineis/Propriedades";
import { useEditor } from "./useEditor";
import { useImagens } from "./useImagens";
import { useSalvarModelo, type ModeloAberto } from "./useSalvarModelo";

/** O editor livre do modelo de catálogo (ADR 0020): novo (parte do modelo pronto), edição e cópia. */
export function EditorDeModelo({ id, duplicar }: { id?: string; duplicar?: boolean }) {
  const notificar = useNotificar();
  const [aberto, setAberto] = useState<ModeloAberto | null>(id ? null : { nome: "", versao: null, documento: MODELO_PADRAO, imagens: {} });

  useEffect(() => {
    if (!id) return;
    let atual = true;
    obterModelo(id)
      .then(({ registro }) => {
        if (!atual) return;
        const documento = registro && lerDocumento(registro.documento);
        if (!registro || !documento) notificar({ tipo: "erro", texto: "Não foi possível abrir o modelo." });
        else setAberto(duplicar ? { nome: `${registro.nome} (cópia)`, versao: null, documento, imagens: registro.imagens } : { id: registro.id, nome: registro.nome, versao: registro.versao, documento, imagens: registro.imagens });
      })
      .catch(() => atual && notificar({ tipo: "erro", texto: "Não foi possível conectar ao servidor." }));
    return () => {
      atual = false;
    };
  }, [id, duplicar, notificar]);

  if (!aberto) return <Carregando rotulo={CADASTRO_DE_MODELOS.carregando} linhas={2} />;
  return <Workspace inicial={aberto} />;
}

const VISTA: Vista = { paginas: true, painel: true, grudar: true, margens: true };

/** Junta as áreas do editor: barra superior, ferramentas, páginas, prancheta e o painel de propriedades e camadas. */
function Workspace({ inicial }: { inicial: ModeloAberto }) {
  const editor = useEditor(inicial.documento);
  const modelo = useSalvarModelo(inicial, editor.documento);
  const imagens = useImagens(inicial.imagens, editor);
  const tamanho = tamanhoDaSuperficie(editor.documento, editor.superficie);
  const zoom = useZoom(tamanho.largura, tamanho.altura, editor.superficie);
  const [vista, setVista] = useState(VISTA);
  const [aba, setAba] = useState("propriedades");
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const [dados, setDados] = useState<DadosDoCatalogo>(() => dadosDeExemplo());
  const paginas = useLarguraAjustavel("editor-de-catalogo.paginas", { padrao: 150, minima: 120, maxima: 240 });
  const painel = useLarguraAjustavel("editor-de-catalogo.painel", { padrao: 264, minima: 232, maxima: 380 });
  const raiz = useRef<HTMLDivElement>(null);
  const gestos = useRef<Gestos | null>(null);
  const focar = () => raiz.current?.focus({ preventScroll: true });

  // O teclado vale desde que o editor abre.
  useEffect(() => focar(), []);

  // A prévia usa os produtos da empresa; sem nenhum cadastrado, os de exemplo.
  useEffect(() => {
    let atual = true;
    obterDadosDoCatalogo({ somenteComEstoque: false })
      .then((d) => atual && setDados(d.secoes.length > 0 ? d : dadosDeExemplo(d.empresa)))
      .catch(() => undefined);
    return () => {
      atual = false;
    };
  }, []);

  const { destaques, coresPorCategoria, folha } = editor.documento;
  // Os números de página do índice são os do PDF com todos os produtos. Só refaz quando a ordem das páginas muda, para
  // arrastar um elemento não redesenhar os outros.
  const estrutura = JSON.stringify([destaques, coresPorCategoria, folha, editor.documento.paginas.map((p) => [p.id, p.tipo, p.antesDaCategoria, p.area?.colunas, p.area?.linhas])]);
  const doPdf = useMemo(() => paginar(editor.documento, dados, "varejo")[0]!.contexto, [estrutura, dados]); // eslint-disable-line react-hooks/exhaustive-deps
  // O que cada página mostraria no PDF: a de produtos e a presa a uma categoria usam os tamanhos dela; as outras, todos.
  const contextoDe = useCallback(
    (daPagina?: Pagina): Contexto => {
      const categoria = daPagina && categoriaDaPagina(daPagina);
      const posicao = Math.max(0, categoria ? secaoDe(dados.secoes, categoria) : 0);
      const secao = dados.secoes[posicao]!;
      const deUmaCategoria = Boolean(categoria) || daPagina?.tipo === "produtos";
      return {
        empresa: dados.empresa,
        preco: "varejo",
        pagina: 1,
        secao,
        produto: secao.produtos[0],
        destaque: corDaCategoria({ destaques, coresPorCategoria }, secao.nome, posicao),
        imagens: imagens.imagens,
        indice: doPdf.indice,
        folhas: doPdf.folhas,
        papel: papelDe({ folha } as Documento),
        tamanhos: tamanhosDoCatalogo(deUmaCategoria ? [secao] : dados.secoes),
      };
    },
    [dados, destaques, coresPorCategoria, folha, doPdf, imagens.imagens],
  );

  const pagina = editor.documento.paginas.find((p) => p.id === editor.superficie);
  const contexto = useMemo(() => contextoDe(pagina), [contextoDe, pagina?.tipo, pagina?.antesDaCategoria]); // eslint-disable-line react-hooks/exhaustive-deps
  const onde =
    editor.superficie === CARTAO
      ? { titulo: "Cartão do produto", detalhe: "repete para cada produto" }
      : { titulo: pagina?.nome || "Sem nome", detalhe: pagina?.tipo === "produtos" ? "página de produtos · repete" : "página fixa" };

  return (
    <div
      ref={raiz}
      tabIndex={-1}
      onKeyDown={(e) =>
        tratarAtalho(e, editor, {
          salvar: () => void modelo.salvar(),
          aproximar: zoom.aproximar,
          ajustar: zoom.ajustar,
          tamanhoReal: zoom.tamanhoReal,
          terminarDesenho: (cancelar) => gestos.current?.terminarDesenho(cancelar) ?? false,
        })
      }
      className="flex h-full min-h-0 flex-col gap-2 p-2 outline-none"
    >
      <h1 className="sr-only">Editor de modelo de catálogo</h1>
      <FontesDoModelo fontes={editor.documento.fontes} />
      <BarraSuperior editor={editor} modelo={modelo} zoom={zoom} vista={vista} aoMudarVista={setVista} />

      <div className="flex min-h-0 flex-1 gap-1.5">
        <Ferramentas editor={editor} aoPedirImagem={() => imagens.pedir(null)} />
        {vista.paginas && (
          <>
            <Paginas editor={editor} contextoDe={contextoDe} largura={paginas.largura} />
            <Divisor rotulo="Largura das páginas" coluna={paginas} lado="esquerda" className="bg-transparent" />
          </>
        )}

        <div className="relative flex min-w-0 flex-1">
          <Canvas editor={editor} zoom={zoom} contexto={contexto} grudando={vista.grudar} margens={vista.margens} aoMenu={(x, y) => setMenu({ x, y })} aoSoltarArquivo={imagens.soltar} gestosRef={gestos} aoFocar={focar} />
          <p className="pointer-events-none absolute left-3 top-3 flex max-w-[calc(100%-1.5rem)] items-center gap-2 truncate rounded-full border border-borda bg-cartao px-3 py-1.5 text-xs shadow-md">
            {(editor.superficie === CARTAO || pagina?.tipo === "produtos") && (
              <span className="text-info">
                <Icone nome="repetir" tamanho={13} />
              </span>
            )}
            <strong className="truncate font-semibold">{onde.titulo}</strong>
            <span className="truncate text-suave">{onde.detalhe}</span>
            {imagens.enviando && <span className="animate-pulse text-info">Enviando imagem...</span>}
          </p>
        </div>

        {vista.painel && (
          <>
            <Divisor rotulo="Largura do painel" coluna={painel} lado="direita" className="bg-transparent" />
            <aside aria-label="Propriedades e camadas" className="flex min-h-0 shrink flex-col overflow-hidden rounded-3xl border border-borda bg-cartao" style={{ width: painel.largura }}>
              <div className="border-b border-borda p-1.5">
                <AbasEmPilula
                  rotulo="Painel"
                  abas={[
                    { id: "propriedades", rotulo: "Propriedades" },
                    { id: "camadas", rotulo: "Camadas" },
                  ]}
                  ativaId={aba}
                  aoAtivar={setAba}
                  idDaAba={(x) => `aba-do-editor-${x}`}
                  idDoPainel={(x) => `painel-do-editor-${x}`}
                />
              </div>
              <div role="tabpanel" id={`painel-do-editor-${aba}`} aria-labelledby={`aba-do-editor-${aba}`} className="min-h-0 flex-1 overflow-y-auto">
                {aba === "camadas" ? <Camadas editor={editor} /> : <Propriedades editor={editor} aoTrocarImagem={imagens.pedir} />}
              </div>
            </aside>
          </>
        )}
      </div>

      <input
        ref={imagens.arquivo}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        aria-label="Arquivo de imagem"
        className="hidden"
        onChange={(e) => {
          void imagens.enviar(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {menu && <MenuDeAcoes x={menu.x} y={menu.y} rotulo="Ações do elemento" aoFechar={() => { setMenu(null); focar(); }} itens={itensDoMenu(editor)} />}
    </div>
  );
}
