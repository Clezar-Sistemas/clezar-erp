import { useEffect, useState } from "react";
import { CampoMoeda } from "@/shared/inputs/CampoMoeda";
import { formatarCentavos } from "@/shared/inputs/dinheiro";
import { useOpcoesDoCadastro } from "@/shared/form/useOpcoesDoCadastro";
import { BlocoLateral, LinhaDoResumo, TelaDeLancamento } from "@/shared/pdv/TelaDeLancamento";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/campos";
import { Campo } from "@/shared/ui/Campo";
import { Combobox } from "@/shared/ui/combobox";
import { useConfirmar } from "@/shared/ui/Confirmacao";
import { Carregando } from "@/shared/ui/Estados";
import { IconeCaixa, IconeLapis } from "@/shared/ui/icones";
import { useNotificar } from "@/shared/ui/Toasts";
import { useOpcoesDeCategoria } from "../categorias/useOpcoesDeCategoria";
import { carregarProdutos, type ProdutoResumo } from "../produtos/api";
import { carregarSelos } from "../selos/api";
import { CADASTRO_DE_SELOS } from "../selos/cadastro";
import { editarProdutosEmLote } from "./api";
import { ajusteDoPedido, precoNovo, precoSemMudanca, type ModoDoPreco, type PrecoEmEdicao } from "./valores";

const POR_PAGINA = 50;
const MAXIMO_DE_PRODUTOS = 500;

const MODOS: { valor: ModoDoPreco; rotulo: string }[] = [
  { valor: "manter", rotulo: "Não mudar" },
  { valor: "valor", rotulo: "Novo valor" },
  { valor: "aumentar", rotulo: "Aumentar em %" },
  { valor: "reduzir", rotulo: "Reduzir em %" },
];

const SITUACOES = [
  { valor: "", rotulo: "Não mudar" },
  { valor: "ativar", rotulo: "Ativar" },
  { valor: "desativar", rotulo: "Desativar" },
];

const centavos = (valor: number | string) => Math.round(Number(valor) * 100);

/**
 * A operação de edição em lote: marcam-se os produtos à esquerda, escolhe-se no painel o que muda, e a lista mostra o antes e o depois
 * antes de aplicar. O servidor aplica em todos ou em nenhum.
 */
export function EditarProdutosEmLote() {
  const notificar = useNotificar();
  const confirmar = useConfirmar();
  const [busca, setBusca] = useState("");
  const [pagina, setPagina] = useState(1);
  const [produtos, setProdutos] = useState<ProdutoResumo[] | null>(null);
  const [total, setTotal] = useState(0);
  const [rodada, setRodada] = useState(0);
  // Os marcados guardam o produto inteiro: a prévia e a contagem continuam valendo ao buscar ou trocar de página.
  const [marcados, setMarcados] = useState<ReadonlyMap<string, ProdutoResumo>>(new Map());
  const [varejo, setVarejo] = useState(precoSemMudanca);
  const [atacado, setAtacado] = useState(precoSemMudanca);
  const [categoriaId, setCategoriaId] = useState("");
  const [situacao, setSituacao] = useState("");
  const [adicionar, setAdicionar] = useState<string[]>([]);
  const [remover, setRemover] = useState<string[]>([]);
  const [salvando, setSalvando] = useState(false);
  const categorias = useOpcoesDeCategoria();
  const selos = useOpcoesDoCadastro(carregarSelos, "", null, CADASTRO_DE_SELOS.raiz, "os selos");

  useEffect(() => {
    let atual = true;
    const espera = setTimeout(() => {
      carregarProdutos({ busca: busca.trim(), filtros: {}, ordenar: [{ coluna: "referencia", direcao: "asc" }], pagina, tamanho: POR_PAGINA })
        .then((p) => {
          if (!atual) return;
          setProdutos(p.itens);
          setTotal(p.total);
        })
        .catch(() => atual && notificar({ tipo: "erro", texto: "Não foi possível carregar os produtos." }));
    }, 250);
    return () => {
      atual = false;
      clearTimeout(espera);
    };
  }, [busca, pagina, rodada, notificar]);

  function marcar(lista: ProdutoResumo[], marcar: boolean) {
    setMarcados((atual) => {
      const novo = new Map(atual);
      for (const p of lista) {
        if (marcar) novo.set(p.id, p);
        else novo.delete(p.id);
      }
      return novo;
    });
  }

  const precoIncompleto = (p: PrecoEmEdicao) => precoNovo(0, p) === null;
  const mudaAlgo = varejo.modo !== "manter" || atacado.modo !== "manter" || categoriaId !== "" || situacao !== "" || adicionar.length > 0 || remover.length > 0;
  const motivoDeNaoAplicar = marcados.size === 0 ? "Marque ao menos um produto."
    : marcados.size > MAXIMO_DE_PRODUTOS ? `No máximo ${MAXIMO_DE_PRODUTOS} produtos por vez.`
    : !mudaAlgo ? "Escolha no painel o que mudar."
    : precoIncompleto(varejo) ? "Informe o percentual do preço de varejo."
    : precoIncompleto(atacado) ? "Informe o percentual do preço de atacado."
    : undefined;

  function limpar() {
    setMarcados(new Map());
    setVarejo(precoSemMudanca());
    setAtacado(precoSemMudanca());
    setCategoriaId("");
    setSituacao("");
    setAdicionar([]);
    setRemover([]);
  }

  async function aplicar() {
    if (motivoDeNaoAplicar || salvando) return;
    const sim = await confirmar({ titulo: "Aplicar as mudanças?", mensagem: `${marcados.size} produto(s) serão alterados. Confira o antes e o depois na lista.`, confirmar: "Aplicar" });
    if (!sim) return;
    setSalvando(true);
    try {
      const resultado = await editarProdutosEmLote({
        produtoIds: [...marcados.keys()],
        precoVarejo: ajusteDoPedido(varejo),
        precoAtacado: ajusteDoPedido(atacado),
        categoriaId: categoriaId || null,
        selosAAdicionar: adicionar,
        selosARemover: remover,
        ativo: situacao === "" ? null : situacao === "ativar",
      });
      if (!resultado.ok) {
        notificar({ tipo: "erro", texto: resultado.erro });
        return;
      }
      notificar({ tipo: "sucesso", texto: `${resultado.alterados} produto(s) alterado(s).` });
      limpar();
      setRodada((r) => r + 1);
    } finally {
      setSalvando(false);
    }
  }

  const paginas = Math.max(Math.ceil(total / POR_PAGINA), 1);
  const todosDaPagina = !!produtos?.length && produtos.every((p) => marcados.has(p.id));
  const nomeDaCategoria = categorias.find((c) => c.valor === categoriaId)?.rotulo;

  const campoDePreco = (rotulo: string, preco: PrecoEmEdicao, mudar: (p: PrecoEmEdicao) => void) => (
    <div className="flex flex-col gap-2">
      <Campo rotulo={rotulo}>{(id) => <Combobox id={id} valor={preco.modo} aoMudar={(modo) => mudar({ ...preco, modo: modo as ModoDoPreco })} opcoes={MODOS} somenteDaLista />}</Campo>
      {preco.modo === "valor" && <CampoMoeda aria-label={`Novo ${rotulo.toLowerCase()}`} valor={preco.valor} aoMudar={(valor) => mudar({ ...preco, valor })} />}
      {(preco.modo === "aumentar" || preco.modo === "reduzir") && (
        <Input aria-label={`Percentual do ${rotulo.toLowerCase()}`} inputMode="decimal" autoComplete="off" className="text-right tabular-nums" value={preco.percentual} onChange={(e) => mudar({ ...preco, percentual: e.target.value.replace(/[^\d,.]/g, "").slice(0, 7) })} />
      )}
    </div>
  );

  const listaDeSelos = (titulo: string, escolhidos: string[], mudar: (ids: string[]) => void, bloqueados: string[]) => (
    <fieldset className="flex flex-col gap-1 text-sm">
      <legend className="mb-1 font-medium">{titulo}</legend>
      {(selos.registros ?? []).map((s) => (
        <label key={s.id} className="flex items-center gap-2">
          <input type="checkbox" checked={escolhidos.includes(s.id)} disabled={bloqueados.includes(s.id)} onChange={(e) => mudar(e.target.checked ? [...escolhidos, s.id] : escolhidos.filter((x) => x !== s.id))} />
          {s.nome}
        </label>
      ))}
    </fieldset>
  );

  const lateral = (
    <>
      <BlocoLateral fixo titulo="Alterações" icone={<IconeLapis />}>
        <div className="flex flex-col gap-3">
          {campoDePreco("Preço de varejo", varejo, setVarejo)}
          {campoDePreco("Preço de atacado", atacado, setAtacado)}
          <Campo rotulo="Categoria">{(id) => <Combobox id={id} valor={categoriaId} aoMudar={setCategoriaId} opcoes={[{ valor: "", rotulo: "Não mudar" }, ...categorias]} digitavel somenteDaLista />}</Campo>
          <Campo rotulo="Situação">{(id) => <Combobox id={id} valor={situacao} aoMudar={setSituacao} opcoes={SITUACOES} somenteDaLista />}</Campo>
        </div>
      </BlocoLateral>
      {(selos.registros?.length ?? 0) > 0 && (
        <BlocoLateral iniciaAberto={false} titulo="Selos" icone={<IconeCaixa />}>
          <div className="flex flex-col gap-3">
            {listaDeSelos("Adicionar", adicionar, setAdicionar, remover)}
            {listaDeSelos("Tirar", remover, setRemover, adicionar)}
          </div>
        </BlocoLateral>
      )}
      <BlocoLateral titulo="Resumo" icone={<IconeCaixa />}>
        <dl>
          <LinhaDoResumo rotulo="Produtos marcados" valor={marcados.size} forte />
        </dl>
      </BlocoLateral>
    </>
  );

  /** O preço como está e, no produto marcado que vai mudar, como fica. */
  const preco = (atual: number | string, mudanca: PrecoEmEdicao, marcado: boolean) => {
    const antes = centavos(atual);
    const depois = marcado ? precoNovo(antes, mudanca) : null;
    if (depois === null || depois === antes) return formatarCentavos(antes);
    return (
      <>
        <s className="text-suave">{formatarCentavos(antes)}</s> <strong>{formatarCentavos(depois)}</strong>
      </>
    );
  };

  return (
    <TelaDeLancamento
      titulo="Editar produtos em lote"
      lateral={lateral}
      rotuloDoRegistrar="Aplicar mudanças"
      rotuloRegistrando="Aplicando..."
      motivoDeNaoRegistrar={motivoDeNaoAplicar}
      salvando={salvando}
      alterado={marcados.size > 0 && mudaAlgo}
      aoRegistrar={() => void aplicar()}
      aoCancelar={marcados.size > 0 || mudaAlgo ? limpar : undefined}
    >
      <Campo rotulo="Buscar por referência ou nome" className="flex max-w-md flex-col gap-1.5">
        {(id) => (
          <Input
            id={id}
            value={busca}
            onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
            onChange={(e) => {
              setBusca(e.target.value);
              setPagina(1);
            }}
          />
        )}
      </Campo>

      {!produtos ? (
        <Carregando rotulo="Carregando os produtos" linhas={5} />
      ) : produtos.length === 0 ? (
        <p className="text-sm text-suave">Nenhum produto nesta busca.</p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-borda">
          <table className="w-full border-collapse text-sm">
            <caption className="sr-only">Produtos para editar</caption>
            <thead className="text-left text-xs text-suave">
              <tr>
                <th scope="col" className="w-10 px-3 py-2">
                  <input type="checkbox" aria-label="Marcar todos desta página" checked={todosDaPagina} onChange={(e) => marcar(produtos, e.target.checked)} />
                </th>
                <th scope="col" className="px-3 py-2 font-normal">Produto</th>
                <th scope="col" className="px-3 py-2 font-normal">Categoria</th>
                <th scope="col" className="px-3 py-2 text-right font-normal">Varejo</th>
                <th scope="col" className="px-3 py-2 text-right font-normal">Atacado</th>
                <th scope="col" className="px-3 py-2 font-normal">Situação</th>
              </tr>
            </thead>
            <tbody>
              {produtos.map((p) => {
                const marcado = marcados.has(p.id);
                const ativo = marcado && situacao !== "" ? situacao === "ativar" : p.ativo;
                return (
                  <tr key={p.id} className="border-t border-borda">
                    <td className="px-3 py-2">
                      <input type="checkbox" aria-label={`Marcar ${p.referencia}`} checked={marcado} onChange={(e) => marcar([p], e.target.checked)} />
                    </td>
                    <td className="px-3 py-2">
                      <span className="font-medium">{p.referencia}</span> · {p.nome}
                    </td>
                    <td className="px-3 py-2 text-suave">
                      {marcado && nomeDaCategoria && nomeDaCategoria !== p.categoria ? <strong className="text-texto">{nomeDaCategoria}</strong> : (p.categoria ?? "—")}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">{preco(p.precoVarejo, varejo, marcado)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{preco(p.precoAtacado, atacado, marcado)}</td>
                    <td className="px-3 py-2">{ativo ? "Ativo" : "Inativo"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex items-center gap-2 text-sm">
        <Button type="button" variante="contorno" motivoDesabilitado={pagina > 1 ? undefined : "Você está na primeira página."} onClick={() => setPagina((p) => p - 1)}>
          Anterior
        </Button>
        <span className="text-suave">
          Página {pagina} de {paginas}
        </span>
        <Button type="button" variante="contorno" motivoDesabilitado={pagina < paginas ? undefined : "Você está na última página."} onClick={() => setPagina((p) => p + 1)}>
          Próxima
        </Button>
      </div>
    </TelaDeLancamento>
  );
}
