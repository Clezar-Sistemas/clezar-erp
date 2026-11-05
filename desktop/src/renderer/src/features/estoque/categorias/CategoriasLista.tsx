import { useNavegacao } from "@/app/navegacao";
import type { AcaoDaGrid } from "@/shared/grid/DataGrid";
import type { ColunaGrid } from "@/shared/grid/logica";
import { IconeSubnivel } from "@/shared/ui/icones";
import { ListaDeCadastro } from "@/features/estoque/ListaDeCadastro";
import { alterarSituacaoDaCategoria, carregarCategorias, type CategoriaResumo } from "./api";
import { CADASTRO_DE_CATEGORIAS } from "./cadastro";
import { CategoriaNaArvore } from "./CategoriaNaArvore";

/** Quantos níveis a árvore aceita (ArvoreDeCategorias.ProfundidadeMaxima, no servidor). */
const NIVEL_MAXIMO = 8;

const SIM_NAO = [{ valor: "true", rotulo: "Sim" }, { valor: "false", rotulo: "Não" }];

// Os `id` são os nomes que o servidor publica para ordenar e filtrar (ver CategoriaService). Sem ordem pedida, a lista vem
// na ordem da árvore: cada categoria seguida das suas subcategorias. Ordenar e filtrar pela coluna usa o caminho inteiro.
const COLUNAS: ColunaGrid<CategoriaResumo>[] = [
  { id: "caminho", titulo: "Categoria", celula: (c, ramo) => <CategoriaNaArvore categoria={c} ramo={ramo} />, larguraPadrao: 420, ordenavel: true, filtro: { tipo: "texto" } },
  { id: "ativo", titulo: "Ativo", celula: (c) => (c.ativo ? "Sim" : "Não"), ordenavel: true, agrupavel: true, filtro: { tipo: "selecao", opcoes: SIM_NAO } },
];

export function CategoriasLista() {
  const { abrir } = useNavegacao();

  // Criar já dentro desta categoria: abre o cadastro novo com ela escolhida como a de cima. Sem sentido quando ela está
  // desativada (o servidor recusa pai inativo) ou já no último nível da árvore.
  function novaSubcategoria(c: CategoriaResumo): AcaoDaGrid[] {
    const indisponivelPorque = !c.ativo
      ? "Categoria desativada: reative antes de criar subcategorias."
      : Number(c.nivel) >= NIVEL_MAXIMO
        ? `A árvore já está no último nível (${NIVEL_MAXIMO}).`
        : undefined;
    return [
      {
        id: "subcategoria",
        rotulo: `Nova subcategoria em ${c.nome}`,
        rotuloDoMenu: "Nova subcategoria",
        icone: <IconeSubnivel />,
        indisponivelPorque,
        aoClicar: () => void abrir(`${CADASTRO_DE_CATEGORIAS.raiz}/novo/${c.id}`),
      },
    ];
  }

  return (
    <ListaDeCadastro
      textos={CADASTRO_DE_CATEGORIAS}
      raiz={CADASTRO_DE_CATEGORIAS.raiz}
      colunas={COLUNAS}
      carregar={carregarCategorias}
      alterarSituacao={alterarSituacaoDaCategoria}
      acoesExtras={novaSubcategoria}
      arvore={{ nivel: (c) => Number(c.nivel) }}
    />
  );
}
