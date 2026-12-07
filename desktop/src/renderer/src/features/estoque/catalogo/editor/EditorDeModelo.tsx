import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useBloqueioDeNavegacao, useNavegacao } from "@/app/navegacao";
import { paraBase64, reduzirFoto, reduzirLogo } from "@/shared/lib/imagem";
import { avisarMudanca } from "@/shared/lib/mudancas";
import { Button } from "@/shared/ui/button";
import { Input, Label } from "@/shared/ui/campos";
import { Carregando } from "@/shared/ui/Estados";
import { useNotificar } from "@/shared/ui/Toasts";
import { atualizarModelo, criarModelo, enviarImagemDoModelo, obterDadosDoCatalogo, obterModelo } from "../api";
import { CADASTRO_DE_MODELOS } from "../cadastro";
import { lerDocumento, type Contexto, type DadosDoCatalogo, type Documento, type Elemento } from "../modelo";
import { MODELO_PADRAO } from "../modeloPadrao";
import { dadosDeExemplo, tamanhosDoCatalogo } from "../paginar";
import { CARTAO, colar, comElementos, elementosDe, moverPagina, mudarElementos, mudarPagina, novaPagina, novoElemento, type Novidade } from "./documento";
import { desfazer, novoHistorico, refazer, registrar, type Caixa, type Historico } from "./geometria";
import { AREA, Prancheta } from "./Prancheta";
import { Propriedades } from "./Propriedades";

interface Aberto {
  id?: string;
  nome: string;
  versao: number | string | null;
  documento: Documento;
  imagens: Record<string, string>;
}

/** Imagem maior que isto nem é reduzida: o servidor recusaria. */
const LADO_DA_IMAGEM = 1600;

/** O editor livre do modelo de catálogo (ADR 0020): novo (parte do modelo pronto), edição e cópia. */
export function EditorDeModelo({ id, duplicar }: { id?: string; duplicar?: boolean }) {
  const notificar = useNotificar();
  const [aberto, setAberto] = useState<Aberto | null>(id ? null : { nome: "", versao: null, documento: MODELO_PADRAO, imagens: {} });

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
  return <Editor inicial={aberto} />;
}

function Editor({ inicial }: { inicial: Aberto }) {
  const notificar = useNotificar();
  const { navegar } = useNavegacao();
  const [historico, setHistorico] = useState<Historico<Documento>>(() => novoHistorico(inicial.documento));
  const documento = historico.atual;
  const [nome, setNome] = useState(inicial.nome);
  const [gravado, setGravado] = useState({ id: inicial.id, versao: inicial.versao, nome: inicial.nome, documento: inicial.documento });
  const [imagens, setImagens] = useState(inicial.imagens);
  const [superficie, setSuperficie] = useState(inicial.documento.paginas[0]?.id ?? CARTAO);
  const [selecao, setSelecao] = useState<string[]>([]);
  const [zoom, setZoom] = useState(0.75);
  const [salvando, setSalvando] = useState(false);
  const [dados, setDados] = useState<DadosDoCatalogo>(() => dadosDeExemplo());
  const raiz = useRef<HTMLDivElement>(null);
  const arquivo = useRef<HTMLInputElement>(null);
  /** O elemento cuja imagem está sendo trocada; nulo, o arquivo escolhido vira um elemento novo. */
  const trocando = useRef<string | null>(null);
  const copiados = useRef<Elemento[]>([]);

  const sujo = documento !== gravado.documento || nome !== gravado.nome;
  useBloqueioDeNavegacao(sujo);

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

  const mudar = useCallback((novo: Documento, grupo?: string) => setHistorico((h) => registrar(h, novo, grupo)), []);

  const contexto = useMemo<Contexto>(() => {
    const secao = dados.secoes[0]!;
    return {
      empresa: dados.empresa,
      preco: "varejo",
      pagina: 1,
      secao,
      produto: secao.produtos[0],
      destaque: documento.destaques[0] ?? "#2f5fd0",
      imagens,
      indice: dados.secoes.map((s, i) => ({ nome: s.nome, pagina: i + 3, destaque: documento.destaques[i % documento.destaques.length] ?? "#2f5fd0" })),
      tamanhos: tamanhosDoCatalogo(dados.secoes),
    };
  }, [dados, documento.destaques, imagens]);

  const pagina = documento.paginas.find((p) => p.id === superficie);
  const elementos = elementosDe(documento, superficie);

  function abrir(nova: string) {
    setSuperficie(nova);
    setSelecao([]);
  }

  function adicionar(qual: Novidade, imagemChave?: string) {
    const novo = novoElemento(documento, superficie, qual, imagemChave);
    mudar(comElementos(documento, superficie, (es) => [...es, novo]));
    setSelecao([novo.id]);
  }

  function excluir() {
    mudar(comElementos(documento, superficie, (es) => es.filter((e) => !selecao.includes(e.id))));
    setSelecao([]);
  }

  function colarElementos(origem: Elemento[]) {
    if (origem.length === 0) return;
    const resultado = colar(documento, superficie, origem);
    mudar(resultado.documento);
    setSelecao(resultado.ids);
  }

  const marcados = () => elementos.filter((e) => selecao.includes(e.id));

  function aoMudarCaixas(caixas: Record<string, Caixa>, grupo: string) {
    setHistorico((h) => {
      let novo = h.atual;
      for (const [id, c] of Object.entries(caixas)) {
        const caixa = { x: c.x, y: c.y, largura: c.largura, altura: c.altura };
        const area = novo.paginas.find((p) => p.id === superficie)?.area;
        novo = id === AREA && area ? mudarPagina(novo, superficie, { area: { ...area, ...caixa } }) : mudarElementos(novo, superficie, [id], { ...caixa, rotacao: c.rotacao });
      }
      return registrar(h, novo, grupo);
    });
  }

  async function escolherImagem(escolhido: File | undefined) {
    if (!escolhido) return;
    try {
      // JPEG continua JPEG (foto pesa menos); o resto vai em PNG, que mantém a transparência.
      const reduzida = escolhido.type === "image/jpeg" ? await reduzirFoto(escolhido) : await reduzirLogo(escolhido, LADO_DA_IMAGEM);
      const imagem = await enviarImagemDoModelo(await paraBase64(reduzida));
      if (!imagem) {
        notificar({ tipo: "erro", texto: "O servidor recusou a imagem: use JPEG, PNG ou WebP de até 3 MB." });
        return;
      }
      setImagens((i) => ({ ...i, [imagem.chave]: imagem.url }));
      if (trocando.current) mudar(mudarElementos(documento, superficie, [trocando.current], { imagemChave: imagem.chave }));
      else adicionar("arquivo", imagem.chave);
    } catch {
      notificar({ tipo: "erro", texto: "Não foi possível abrir essa imagem." });
    }
  }

  function pedirImagem(idDoElemento: string | null) {
    trocando.current = idDoElemento;
    arquivo.current?.click();
  }

  async function salvar() {
    if (nome.trim().length < 2) {
      notificar({ tipo: "erro", texto: "Dê um nome ao modelo." });
      return;
    }
    setSalvando(true);
    try {
      const pedido = { nome: nome.trim(), versao: gravado.versao, documento };
      const resultado = gravado.id ? await atualizarModelo(gravado.id, pedido) : await criarModelo(pedido);
      if (!resultado.ok || !resultado.registro) {
        const erro = resultado.ok ? undefined : resultado;
        notificar({ tipo: "erro", texto: (erro && "erro" in erro && typeof erro.erro === "string" ? erro.erro : undefined) ?? "Não foi possível salvar o modelo. Confira se o nome já não está em uso." });
        return;
      }
      const registro = resultado.registro;
      setGravado({ id: registro.id, versao: registro.versao, nome, documento });
      avisarMudanca(CADASTRO_DE_MODELOS.raiz);
      notificar({ tipo: "sucesso", texto: "Modelo salvo." });
      // O cadastro novo vira a edição dele, para o próximo salvar atualizar (e não criar outro).
      if (!gravado.id) void navegar(`${CADASTRO_DE_MODELOS.raiz}/${registro.id}/editar`, { forcar: true });
    } finally {
      setSalvando(false);
    }
  }

  function aoTeclar(e: KeyboardEvent) {
    const mod = e.metaKey || e.ctrlKey;
    const tecla = e.key.toLowerCase();
    if (mod && tecla === "s") {
      e.preventDefault();
      void salvar();
      return;
    }
    // Num campo de texto as teclas são dele.
    if ((e.target as HTMLElement).closest("input, textarea, select")) return;
    const passo = e.shiftKey ? 5 : 1;
    const setas: Record<string, [number, number]> = { arrowleft: [-passo, 0], arrowright: [passo, 0], arrowup: [0, -passo], arrowdown: [0, passo] };

    if (mod && tecla === "z") setHistorico(e.shiftKey ? refazer : desfazer);
    else if (mod && tecla === "y") setHistorico(refazer);
    else if (mod && tecla === "c") copiados.current = marcados();
    else if (mod && tecla === "v") colarElementos(copiados.current);
    else if (mod && tecla === "d") colarElementos(marcados());
    else if (mod && tecla === "a") setSelecao(elementos.map((x) => x.id));
    else if (tecla === "delete" || tecla === "backspace") excluir();
    else if (tecla === "escape") setSelecao([]);
    else if (setas[tecla] && selecao.length > 0) {
      const [dx, dy] = setas[tecla];
      mudar(comElementos(documento, superficie, (es) => es.map((x) => (selecao.includes(x.id) ? { ...x, x: x.x + dx, y: x.y + dy } : x))), `setas-${selecao.join()}`);
    } else return;
    e.preventDefault();
  }

  const novidades: { qual: Novidade; rotulo: string; onde?: "cartao" | "pagina" }[] = [
    { qual: "texto", rotulo: "Texto" },
    { qual: "retangulo", rotulo: "Retângulo" },
    { qual: "circulo", rotulo: "Círculo" },
    { qual: "logo", rotulo: "Logo" },
    { qual: "botao", rotulo: "Botão WhatsApp" },
    { qual: "indice", rotulo: "Índice", onde: "pagina" },
    { qual: "tamanhos", rotulo: "Tamanhos", onde: "pagina" },
    { qual: "foto", rotulo: "Foto do produto", onde: "cartao" },
    { qual: "selos", rotulo: "Selos", onde: "cartao" },
  ];

  const paginaDeCima = documento.paginas.findIndex((p) => p.id === superficie) === 0;
  const paginaDeBaixo = documento.paginas.findIndex((p) => p.id === superficie) === documento.paginas.length - 1;
  const itemDaLista = (ativo: boolean) => `cursor-pointer rounded-padrao px-2 py-1.5 text-left text-sm ${ativo ? "bg-fundo-suave font-medium" : "text-suave hover:text-texto"}`;

  return (
    <div ref={raiz} tabIndex={-1} onKeyDown={aoTeclar} className="flex h-full min-h-0 flex-col gap-3 p-3 outline-none">
      <h1 className="sr-only">Editor de modelo de catálogo</h1>

      <div className="flex flex-wrap items-center gap-2">
        <Label htmlFor="nome-do-modelo">Nome do modelo</Label>
        <Input id="nome-do-modelo" className="w-56" value={nome} maxLength={100} onChange={(e) => setNome(e.target.value)} />
        <Button onClick={() => void salvar()} motivoDesabilitado={salvando ? "Salvando..." : !sujo && gravado.id ? "Nenhuma alteração para salvar." : undefined}>
          {salvando ? "Salvando..." : "Salvar modelo"}
        </Button>
        <Button variante="fantasma" tamanho="pequeno" onClick={() => setHistorico(desfazer)} motivoDesabilitado={historico.antes.length === 0 ? "Nada para desfazer." : undefined}>
          Desfazer
        </Button>
        <Button variante="fantasma" tamanho="pequeno" onClick={() => setHistorico(refazer)} motivoDesabilitado={historico.depois.length === 0 ? "Nada para refazer." : undefined}>
          Refazer
        </Button>
        <label className="ml-auto flex items-center gap-2 text-xs text-suave">
          Zoom
          <input type="range" min={0.4} max={2} step={0.05} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} />
        </label>
      </div>

      <div role="toolbar" aria-label="Adicionar elemento" className="flex flex-wrap gap-1">
        {novidades
          .filter((n) => !n.onde || (n.onde === "cartao") === (superficie === CARTAO))
          .map((n) => (
            <Button key={n.qual} variante="contorno" tamanho="pequeno" onClick={() => adicionar(n.qual)}>
              {n.rotulo}
            </Button>
          ))}
        <Button variante="contorno" tamanho="pequeno" onClick={() => pedirImagem(null)}>
          Imagem...
        </Button>
        <input
          ref={arquivo}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          aria-label="Arquivo de imagem"
          className="hidden"
          onChange={(e) => {
            void escolherImagem(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-[13rem_minmax(0,1fr)_16rem] gap-3">
        <nav aria-label="Páginas do modelo" className="flex min-h-0 flex-col gap-1 overflow-auto rounded-xl border border-borda bg-cartao p-2">
          {documento.paginas.map((p) => (
            <button key={p.id} type="button" aria-current={p.id === superficie || undefined} className={itemDaLista(p.id === superficie)} onClick={() => abrir(p.id)}>
              {p.nome || "Sem nome"}
            </button>
          ))}
          <button type="button" aria-current={superficie === CARTAO || undefined} className={`${itemDaLista(superficie === CARTAO)} mt-2 border border-dashed border-borda`} onClick={() => abrir(CARTAO)}>
            Cartão do produto
          </button>
          <div className="mt-3 flex flex-col gap-1">
            {(["fixa", "produtos"] as const).map((tipo) => (
              <Button
                key={tipo}
                variante="contorno"
                tamanho="pequeno"
                onClick={() => {
                  const nova = novaPagina(tipo);
                  mudar({ ...documento, paginas: [...documento.paginas, nova] });
                  abrir(nova.id);
                }}
              >
                {tipo === "fixa" ? "Nova página" : "Página de produtos"}
              </Button>
            ))}
            {pagina && (
              <>
                <Button variante="fantasma" tamanho="pequeno" onClick={() => mudar(moverPagina(documento, pagina.id, -1))} motivoDesabilitado={paginaDeCima ? "Já é a primeira." : undefined}>
                  Subir página
                </Button>
                <Button variante="fantasma" tamanho="pequeno" onClick={() => mudar(moverPagina(documento, pagina.id, 1))} motivoDesabilitado={paginaDeBaixo ? "Já é a última." : undefined}>
                  Descer página
                </Button>
                <Button
                  variante="fantasma"
                  tamanho="pequeno"
                  motivoDesabilitado={documento.paginas.length === 1 ? "O modelo precisa de uma página." : undefined}
                  onClick={() => {
                    const resto = documento.paginas.filter((p) => p.id !== pagina.id);
                    mudar({ ...documento, paginas: resto });
                    abrir(resto[0]!.id);
                  }}
                >
                  Excluir página
                </Button>
              </>
            )}
          </div>
        </nav>

        <div className="min-h-0 overflow-auto rounded-xl border border-borda bg-fundo-suave p-8">
          {/* Uma página desfeita deixa de existir: mostra a primeira no lugar. */}
          <Prancheta
            documento={documento}
            superficie={pagina || superficie === CARTAO ? superficie : documento.paginas[0]!.id}
            contexto={contexto}
            produtos={contexto.secao?.produtos ?? []}
            selecao={selecao}
            zoom={zoom}
            aoSelecionar={setSelecao}
            aoMudarCaixas={aoMudarCaixas}
            aoFocar={() => raiz.current?.focus({ preventScroll: true })}
          />
        </div>

        <aside aria-label="Propriedades" className="min-h-0 overflow-auto rounded-xl border border-borda bg-cartao p-3">
          <Propriedades documento={documento} superficie={superficie} selecao={selecao} aoMudar={mudar} aoDuplicar={() => colarElementos(marcados())} aoExcluir={excluir} aoTrocarImagem={pedirImagem} />
        </aside>
      </div>
    </div>
  );
}
