import { useNavegacao } from "@/app/navegacao";
import type { AcaoDaGrid } from "@/shared/grid/DataGrid";
import type { ColunaGrid, PaginaGrid, ParamsGrid } from "@/shared/grid/logica";
import { IconeSubnivel } from "@/shared/ui/icones";
import { ListaDeCadastro } from "@/app/ListaDeCadastro";
import type { RotasDoCadastro, TextosDoCadastro } from "@/app/cadastro";
import { CategoriaNaArvore } from "./CategoriaNaArvore";
import { NIVEL_MAXIMO, type ResumoDeCategoria } from "./arvore";

const SIM_NAO = [{ valor: "true", rotulo: "Sim" }, { valor: "false", rotulo: "Não" }];

interface Props<T extends ResumoDeCategoria> {
  cadastro: TextosDoCadastro & RotasDoCadastro;
  carregar(params: ParamsGrid, sinal: AbortSignal): Promise<PaginaGrid<T>>;
  alterarSituacao(id: string, ativo: boolean): Promise<boolean>;
  /** Colunas próprias da categoria (a natureza, por exemplo), entre a árvore e a situação. Os `id` são os nomes que o servidor publica para ordenar e filtrar. */
  colunasExtras?: ColunaGrid<T>[];
}

/**
 * A lista de categorias em árvore: cada categoria seguida das suas subcategorias, que se recolhem e expandem, com "Nova subcategoria"
 * em cada linha. Serve a toda categoria em árvore; cada uma só dá os textos, a API e, se tiver, as colunas próprias.
 * Sem ordem pedida, a lista vem na ordem da árvore; ordenar e filtrar pela coluna usa o caminho inteiro.
 */
export function CategoriasEmArvoreLista<T extends ResumoDeCategoria>({ cadastro, carregar, alterarSituacao, colunasExtras = [] }: Props<T>) {
  const { abrir } = useNavegacao();

  const colunas: ColunaGrid<T>[] = [
    { id: "caminho", titulo: "Categoria", celula: (c, ramo) => <CategoriaNaArvore categoria={c} ramo={ramo} />, larguraPadrao: 420, ordenavel: true, filtro: { tipo: "texto" } },
    ...colunasExtras,
    { id: "ativo", titulo: "Ativo", celula: (c) => (c.ativo ? "Sim" : "Não"), ordenavel: true, agrupavel: true, filtro: { tipo: "selecao", opcoes: SIM_NAO, emPilulas: true } },
  ];

  // Criar já dentro desta categoria: abre o cadastro novo com ela escolhida como a de cima. Sem sentido quando ela está
  // desativada (o servidor recusa pai inativo) ou já no último nível da árvore.
  function novaSubcategoria(c: T): AcaoDaGrid[] {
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
        aoClicar: () => void abrir(`${cadastro.raiz}/novo/${c.id}`),
      },
    ];
  }

  return (
    <ListaDeCadastro
      textos={cadastro}
      raiz={cadastro.raiz}
      colunas={colunas}
      carregar={carregar}
      alterarSituacao={alterarSituacao}
      acoesExtras={novaSubcategoria}
      arvore={{ nivel: (c) => Number(c.nivel) }}
    />
  );
}
