import type { ReactNode } from "react";
import { useConfirmar } from "@/shared/ui/Confirmacao";
import { IconeAbrir, IconeCopiar, IconeInativar, IconeOlho, IconeReativar } from "@/shared/ui/icones";
import { useNotificar } from "@/shared/ui/Toasts";
import { useNavegacao } from "@/app/navegacao";
import { avisarMudanca } from "@/shared/lib/mudancas";
import { TelaDeListagem } from "@/app/TelaDeListagem";
import type { AcaoDaGrid, AcaoEmLote } from "@/shared/grid/DataGrid";
import type { ColunaGrid, PaginaGrid, ParamsGrid } from "@/shared/grid/logica";
import type { TextosDoCadastro } from "@/app/cadastro";

interface Props<T extends { id: string; nome: string; ativo: boolean }> {
  textos: TextosDoCadastro;
  /** A raiz das rotas do cadastro ("estoque/marcas"). */
  raiz: string;
  /** Os `id` das colunas são os nomes que o servidor publica para ordenar e filtrar. */
  colunas: ColunaGrid<T>[];
  carregar(params: ParamsGrid, sinal: AbortSignal): Promise<PaginaGrid<T>>;
  /** Sem ela, o cadastro não inativa nem reativa (ex.: as empresas do próprio usuário). */
  alterarSituacao?(id: string, ativo: boolean): Promise<boolean>;
  /** Falso tira o botão de novo cadastro. */
  criavel?: boolean;
  /** Ações só deste cadastro (ex.: "Nova subcategoria"), no menu de três pontos e do botão direito, antes de visualizar. */
  acoesExtras?: (registro: T) => AcaoDaGrid[];
  /** Botões deste cadastro ao lado do "+": ver `DataGrid`. */
  extrasDaBarra?: ReactNode;
  /** Ação oferecida quando a lista está vazia de verdade (ex.: "Criar os meios mais comuns"). `recarregar` atualiza a lista. */
  acaoVazia?: (recarregar: () => void) => ReactNode;
  /** Cadastro em árvore (categorias): as linhas com subitens podem ser recolhidas. */
  arvore?: { nivel: (registro: T) => number };
  /** Falso tira "Duplicar" do menu: cadastros de identidade única (usuário) não se copiam. */
  duplicavel?: boolean;
  /** Caixas de marcar e ações sobre as marcadas: ver `DataGrid`. */
  selecao?: { rotulo: (registro: T) => string; acoes: AcaoEmLote<T>[] };
}

/** A lista de um cadastro de apoio do estoque: ver, editar, inativar/reativar e duplicar. Cada cadastro dá as colunas e os textos. */
export function ListaDeCadastro<T extends { id: string; nome: string; ativo: boolean }>({ textos, raiz, colunas, carregar, alterarSituacao, acoesExtras, acaoVazia, arvore, duplicavel = true, criavel = true, selecao, extrasDaBarra }: Props<T>) {
  const { abrir } = useNavegacao();
  const confirmar = useConfirmar();
  const notificar = useNotificar();

  async function mudarSituacao(r: T, recarregar: () => void) {
    const inativar = r.ativo;
    if (inativar) {
      const sim = await confirmar({
        titulo: `Inativar ${textos.singular}?`,
        mensagem: textos.mensagemInativar(r.nome),
        confirmar: "Inativar",
        perigo: true,
      });
      if (!sim) return;
    }
    if (await alterarSituacao?.(r.id, !inativar)) {
      avisarMudanca(raiz);
      notificar({ tipo: "sucesso", texto: inativar ? textos.inativado : textos.reativado });
      recarregar();
    } else {
      notificar({ tipo: "erro", texto: `Não foi possível alterar a situação da ${textos.singular}.` });
    }
  }

  return (
    <TelaDeListagem
      selecao={selecao}
      nome={textos.plural}
      extrasDaBarra={extrasDaBarra}
      colunas={colunas}
      carregar={carregar}
      idDaLinha={(r) => r.id}
      // Duplo clique e Enter abrem para edição.
      rotaDaLinha={(r) => `${raiz}/${r.id}/editar`}
      // O ícone abre o registro (o mesmo que o Enter na linha); o resto vai para o menu de três pontos, com a inativação por último.
      acoes={(r, recarregar) => [
        { id: "abrir", rotulo: `Abrir ${r.nome}`, rotuloDoMenu: "Abrir", icone: <IconeAbrir />, tom: "info", aoClicar: () => void abrir(`${raiz}/${r.id}/editar`) },
        ...(acoesExtras?.(r).map((a) => ({ ...a, secundaria: true })) ?? []),
        { id: "ver", rotulo: `Visualizar ${r.nome}`, rotuloDoMenu: "Visualizar", icone: <IconeOlho />, secundaria: true, aoClicar: () => void abrir(`${raiz}/${r.id}`) },
        ...(duplicavel ? [{ id: "duplicar", rotulo: "Duplicar", icone: <IconeCopiar />, secundaria: true, aoClicar: () => void abrir(`${raiz}/${r.id}/duplicar`) }] : []),
        ...(alterarSituacao
          ? [
              {
                id: "situacao",
                rotulo: r.ativo ? `Inativar ${r.nome}` : `Reativar ${r.nome}`,
                rotuloDoMenu: r.ativo ? "Inativar" : "Reativar",
                icone: r.ativo ? <IconeInativar /> : <IconeReativar />,
                tom: r.ativo ? ("perigo" as const) : ("sucesso" as const),
                secundaria: true,
                aoClicar: () => void mudarSituacao(r, recarregar),
              },
            ]
          : []),
      ]}
      novo={criavel ? { rotulo: textos.novo, rota: `${raiz}/novo` } : undefined}
      filtrosIniciais={{ ativo: "true" }}
      acaoVazia={acaoVazia}
      arvore={arvore}
    />
  );
}
