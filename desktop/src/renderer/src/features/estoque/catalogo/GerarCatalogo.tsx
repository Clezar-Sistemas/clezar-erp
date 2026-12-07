import { useCallback, useEffect, useMemo, useState } from "react";
import { obterArvoreDeCategorias } from "@/features/estoque/categorias/api";
import { carregarColecoes } from "@/features/estoque/colecoes/api";
import { CADASTRO_DE_COLECOES } from "@/features/estoque/colecoes/cadastro";
import { carregarProdutos } from "@/features/estoque/produtos/api";
import { useOpcoesDoCadastro } from "@/shared/form/useOpcoesDoCadastro";
import { Button } from "@/shared/ui/button";
import { Input, Label } from "@/shared/ui/campos";
import { Segmentado } from "@/shared/ui/Segmentado";
import { useNotificar } from "@/shared/ui/Toasts";
import { carregarModelos, obterDadosDoCatalogo, obterModelo, type ModeloResumo } from "./api";
import { CADASTRO_DE_MODELOS } from "./cadastro";
import { FolhaDoCatalogo } from "./Desenho";
import { Impressao } from "./Impressao";
import { lerDocumento, type DadosDoCatalogo, type Documento, type TipoDePreco } from "./modelo";
import { MODELO_PADRAO } from "./modeloPadrao";
import { paginar } from "./paginar";

const PADRAO = "";

interface ModeloEscolhido {
  documento: Documento;
  imagens: Record<string, string>;
}

type Produto = { id: string; referencia: string; nome: string };
type Categoria = { id: string; nome: string; nivel: number | string; ativo: boolean };

const alternar = (lista: string[], id: string) => (lista.includes(id) ? lista.filter((i) => i !== id) : [...lista, id]);

/** Quanto a folha A4 encolhe na prévia. */
const ESCALA_DA_PREVIA = 0.55;

function Marcadores({ rotulo, itens, marcados, aoMudar, vazio }: { rotulo: string; itens: { id: string; nome: string; recuo?: number }[]; marcados: string[]; aoMudar: (ids: string[]) => void; vazio: string }) {
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1.5 text-sm font-medium">{rotulo}</legend>
      {itens.length === 0 && <p className="text-sm text-suave">{vazio}</p>}
      <div className="flex max-h-48 flex-col gap-1 overflow-auto">
        {itens.map((item) => (
          <label key={item.id} className="flex cursor-pointer items-center gap-2 text-sm" style={{ paddingLeft: `${(item.recuo ?? 0) * 1.25}rem` }}>
            <input type="checkbox" checked={marcados.includes(item.id)} onChange={() => aoMudar(alternar(marcados, item.id))} />
            {item.nome}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * Operação "Gerar catálogo" (ADR 0020): escolhe o modelo e o recorte, mostra a prévia e salva o PDF. `produtosIniciais` vem da
 * lista de produtos (os que estavam marcados).
 */
export function GerarCatalogo({ produtosIniciais = [] }: { produtosIniciais?: string[] }) {
  const notificar = useNotificar();
  const [modelos, setModelos] = useState<ModeloResumo[]>([]);
  const [modeloId, setModeloId] = useState(PADRAO);
  const [preco, setPreco] = useState<TipoDePreco>("varejo");
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [categoriaIds, setCategoriaIds] = useState<string[]>([]);
  const [colecaoIds, setColecaoIds] = useState<string[]>([]);
  const [produtoIds, setProdutoIds] = useState<string[]>(produtosIniciais);
  const [nomes, setNomes] = useState<Record<string, Produto>>({});
  const [busca, setBusca] = useState("");
  const [achados, setAchados] = useState<Produto[]>([]);
  const [somenteComEstoque, setSomenteComEstoque] = useState(false);
  const [previa, setPrevia] = useState<{ dados: DadosDoCatalogo; modelo: ModeloEscolhido; preco: TipoDePreco } | null>(null);
  const [montando, setMontando] = useState(false);
  const [imprimindo, setImprimindo] = useState(false);
  const colecoes = useOpcoesDoCadastro(carregarColecoes, "", null, CADASTRO_DE_COLECOES.raiz, "as coleções");

  useEffect(() => {
    const controlador = new AbortController();
    carregarModelos({ busca: "", filtros: { ativo: "true" }, ordenar: [{ coluna: "nome", direcao: "asc" }], pagina: 1, tamanho: 100 })
      .then((p) => !controlador.signal.aborted && setModelos(p.itens))
      .catch(() => !controlador.signal.aborted && notificar({ tipo: "erro", texto: "Não foi possível carregar os modelos." }));
    obterArvoreDeCategorias()
      .then((c) => !controlador.signal.aborted && setCategorias(c.filter((x) => x.ativo)))
      .catch(() => !controlador.signal.aborted && notificar({ tipo: "erro", texto: "Não foi possível carregar as categorias." }));
    return () => controlador.abort();
  }, [notificar]);

  useEffect(() => {
    if (busca.trim().length < 2) {
      setAchados([]);
      return;
    }
    const controlador = new AbortController();
    const espera = setTimeout(() => {
      carregarProdutos({ busca: busca.trim(), filtros: { ativo: "true" }, ordenar: [{ coluna: "referencia", direcao: "asc" }], pagina: 1, tamanho: 8 })
        .then((p) => !controlador.signal.aborted && setAchados(p.itens))
        .catch(() => undefined);
    }, 250);
    return () => {
      clearTimeout(espera);
      controlador.abort();
    };
  }, [busca]);

  // Mudou o recorte, o modelo ou o preço: a prévia já não é a do que está escolhido.
  useEffect(() => setPrevia(null), [modeloId, preco, categoriaIds, colecaoIds, produtoIds, somenteComEstoque]);

  async function montar() {
    setMontando(true);
    try {
      let modelo: ModeloEscolhido = { documento: MODELO_PADRAO, imagens: {} };
      if (modeloId !== PADRAO) {
        const { registro } = await obterModelo(modeloId);
        const documento = registro && lerDocumento(registro.documento);
        if (!registro || !documento) throw new Error("Não foi possível abrir o modelo escolhido.");
        modelo = { documento, imagens: registro.imagens };
      }
      const dados = await obterDadosDoCatalogo({ categoriaIds, colecaoIds, produtoIds, somenteComEstoque });
      if (dados.secoes.length === 0) {
        notificar({ tipo: "erro", texto: "Nenhum produto ativo nesse recorte." });
        return;
      }
      setPrevia({ dados, modelo, preco });
    } catch (erro) {
      notificar({ tipo: "erro", texto: erro instanceof Error ? erro.message : "Não foi possível montar o catálogo." });
    } finally {
      setMontando(false);
    }
  }

  const folhas = useMemo(() => (previa ? paginar(previa.modelo.documento, previa.dados, previa.preco, previa.modelo.imagens) : []), [previa]);

  const salvar = useCallback(async () => {
    const hoje = new Date().toLocaleDateString("pt-BR").replaceAll("/", "-");
    try {
      const resultado = await window.clezar.catalogo.salvarPdf(`Catálogo ${previa?.dados.empresa.nome ?? ""} ${hoje}`);
      if (resultado.ok) notificar({ tipo: "sucesso", texto: "Catálogo salvo em PDF." });
      else if (!resultado.cancelado) notificar({ tipo: "erro", texto: resultado.erro ?? "Não foi possível salvar o PDF." });
    } finally {
      setImprimindo(false);
    }
  }, [notificar, previa]);

  const semContato = previa && !previa.dados.empresa.whatsapp;

  return (
    <div className="grid h-full min-h-0 gap-4 p-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
      <h1 className="sr-only">Gerar catálogo</h1>
      <section aria-label="O que entra no catálogo" className="flex min-h-0 flex-col gap-4 overflow-auto rounded-xl border border-borda bg-cartao p-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="modelo-do-catalogo">Modelo</Label>
          <select id="modelo-do-catalogo" className="h-10 rounded-padrao border border-borda bg-campo px-2 text-sm" value={modeloId} onChange={(e) => setModeloId(e.target.value)}>
            <option value={PADRAO}>Modelo pronto do sistema</option>
            {modelos.map((m) => (
              <option key={m.id} value={m.id}>
                {m.nome}
              </option>
            ))}
          </select>
        </div>
        <Segmentado rotulo="Preço" valor={preco} aoMudar={(v) => setPreco(v as TipoDePreco)} opcoes={[{ valor: "varejo", rotulo: "Varejo" }, { valor: "atacado", rotulo: "Atacado" }]} />
        <label className="flex cursor-pointer items-center gap-2 text-sm">
          <input type="checkbox" checked={somenteComEstoque} onChange={(e) => setSomenteComEstoque(e.target.checked)} />
          Só produtos com estoque
        </label>

        <p className="text-xs text-suave">Sem nada marcado abaixo, entram todos os produtos ativos.</p>
        <Marcadores rotulo="Categorias" vazio="Nenhuma categoria." marcados={categoriaIds} aoMudar={setCategoriaIds} itens={categorias.map((c) => ({ id: c.id, nome: c.nome, recuo: Number(c.nivel) }))} />
        <Marcadores rotulo="Coleções" vazio="Nenhuma coleção." marcados={colecaoIds} aoMudar={setColecaoIds} itens={(colecoes.registros ?? []).map((c) => ({ id: c.id, nome: c.nome }))} />

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="produto-do-catalogo">Produtos escolhidos</Label>
          <Input id="produto-do-catalogo" value={busca} onChange={(e) => setBusca(e.target.value)} />
          {achados.map((p) => (
            <button
              key={p.id}
              type="button"
              className="cursor-pointer truncate rounded-padrao px-2 py-1 text-left text-sm hover:bg-fundo-suave"
              onClick={() => {
                setNomes((n) => ({ ...n, [p.id]: p }));
                setProdutoIds((ids) => (ids.includes(p.id) ? ids : [...ids, p.id]));
                setBusca("");
              }}
            >
              {p.referencia} — {p.nome}
            </button>
          ))}
          {produtoIds.length > 0 && (
            <div className="flex items-center justify-between text-sm">
              <span>{produtoIds.length === 1 ? "1 produto escolhido" : `${produtoIds.length} produtos escolhidos`}</span>
              <Button variante="fantasma" tamanho="pequeno" onClick={() => setProdutoIds([])}>
                Limpar
              </Button>
            </div>
          )}
          <div className="flex flex-wrap gap-1">
            {produtoIds.flatMap((id) =>
              nomes[id] ? (
                <button key={id} type="button" aria-label={`Tirar ${nomes[id].referencia}`} className="cursor-pointer rounded-full border border-borda px-2 py-0.5 text-xs" onClick={() => setProdutoIds((ids) => alternar(ids, id))}>
                  {nomes[id].referencia} ✕
                </button>
              ) : (
                []
              ),
            )}
          </div>
        </div>

        <Button onClick={() => void montar()} disabled={montando}>
          {montando ? "Montando..." : "Ver prévia"}
        </Button>
        <Button variante="contorno" onClick={() => setImprimindo(true)} motivoDesabilitado={!previa ? "Veja a prévia antes de salvar." : imprimindo ? "Gerando o PDF..." : undefined}>
          {imprimindo ? "Gerando..." : "Salvar PDF"}
        </Button>
        <p className="text-xs text-suave">Os modelos ficam em {CADASTRO_DE_MODELOS.plural}, no módulo Estoque.</p>
      </section>

      <section aria-label="Prévia do catálogo" className="min-h-0 overflow-auto rounded-xl border border-borda bg-fundo-suave p-4">
        {!previa && <p className="text-sm text-suave">A prévia aparece aqui.</p>}
        {semContato && <p className="mb-3 rounded-padrao bg-alerta-suave px-3 py-2 text-sm text-alerta">A empresa não tem WhatsApp cadastrado: os botões de pedido ficam sem link.</p>}
        {previa && <p className="mb-3 text-sm text-suave">{folhas.length === 1 ? "1 página" : `${folhas.length} páginas`}</p>}
        {/* Os links ficam inertes na prévia; no PDF funcionam. */}
        <div className="flex flex-wrap justify-center gap-4" onClickCapture={(e) => e.preventDefault()}>
          {folhas.map((folha, i) => (
            <div key={i} className="shadow-md" style={{ zoom: ESCALA_DA_PREVIA }}>
              {/* Sem a âncora: o destino dos links do índice é o da impressão. */}
              <FolhaDoCatalogo folha={{ ...folha, ancora: undefined }} cartao={previa!.modelo.documento.cartao} />
            </div>
          ))}
        </div>
      </section>

      {imprimindo && previa && <Impressao folhas={folhas} cartao={previa.modelo.documento.cartao} aoFicarPronto={() => void salvar()} />}
    </div>
  );
}
