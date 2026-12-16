import { Avatar } from "@/app/Avatar";
import { Selo } from "@/shared/ui/selo";
import { useConfirmar } from "@/shared/ui/Confirmacao";
import { IconeAbrir, IconeCopiar, IconeEncomendas, IconeInativar, IconeNota, IconeOlho, IconeReceber, IconeVendas, IconeReativar } from "@/shared/ui/icones";
import { useNotificar } from "@/shared/ui/Toasts";
import { useNavegacao } from "@/app/navegacao";
import type { CadastroDePessoa, PessoaResumo } from "./cadastro";
import { TelaDeListagem } from "@/app/TelaDeListagem";
import { filtroDeSituacao, type ColunaGrid } from "@/shared/grid/logica";
import { pedirBusca } from "@/shared/lib/buscaPedida";
import { formatarDocumento, formatarTelefone } from "@/shared/lib/documentos";

const cap = (t: string) => t[0]!.toUpperCase() + t.slice(1);


// Os `id` são os nomes que o servidor publica para ordenar e filtrar (ver ClienteService e RevendedorService, que publicam os mesmos).
const COLUNAS: ColunaGrid<PessoaResumo>[] = [
  { id: "nome", titulo: "Nome", celula: (c) => (
    <span className="flex min-w-0 items-center gap-3">
      <Avatar nome={c.nome} foto={c.fotoUrl} className="size-9" />
      <span className="truncate font-medium">{c.nome}</span>
    </span>
  ), larguraPadrao: 260, ordenavel: true },
  { id: "documento", titulo: "CPF/CNPJ", celula: (c) => formatarDocumento(c.documento) || "—", ordenavel: true },
  { id: "telefone", titulo: "Telefone", celula: (c) => (c.telefone ? formatarTelefone(c.telefone) : "—"), ordenavel: true },
  { id: "cidade", titulo: "Cidade", celula: (c) => (c.cidade ? `${c.cidade}${c.uf ? `/${c.uf}` : ""}` : "—"), ordenavel: true, agrupavel: true, grupo: (c) => (c.cidade ? `${c.cidade}${c.uf ? `/${c.uf}` : ""}` : "") },
  { id: "ativo", titulo: "Ativo", celula: (c) => <Selo tom={c.ativo ? "sucesso" : "neutro"}>{c.ativo ? "Sim" : "Não"}</Selo>, ordenavel: true, agrupavel: true, filtro: filtroDeSituacao() },
];

/** As telas onde se rastreia o que a pessoa movimentou. A rota é só um texto: esta feature não importa de outra. */
const LANCAMENTOS = [
  { rotulo: "Rastrear vendas", rota: "vendas/vendas", lista: "vendas", icone: <IconeVendas /> },
  { rotulo: "Rastrear encomendas", rota: "encomendas/encomendas", lista: "encomendas", icone: <IconeEncomendas /> },
  { rotulo: "Rastrear títulos", rota: "financeiro/contas-a-receber", lista: "contas-a-receber", icone: <IconeReceber /> },
];

export function PessoasLista({ cadastro }: { cadastro: CadastroDePessoa }) {
  const { abrir, rota } = useNavegacao();
  const raiz = cadastro.raiz(rota);
  const confirmar = useConfirmar();
  const notificar = useNotificar();

  // A lista de sempre, com o nome na busca: apagar o texto mostra o resto.
  async function rastrear({ rota, lista }: (typeof LANCAMENTOS)[number], nome: string) {
    if (await abrir(rota)) pedirBusca(lista, nome);
  }

  async function mudarSituacao(c: PessoaResumo, recarregar: () => void) {
    const inativar = c.ativo;
    if (inativar) {
      const sim = await confirmar({
        titulo: `Inativar ${cadastro.singular}?`,
        mensagem: cadastro.mensagemInativar(c.nome),
        confirmar: "Inativar",
        perigo: true,
      });
      if (!sim) return;
    }
    if (await cadastro.alterarSituacao(c.id, !inativar)) {
      notificar({ tipo: "sucesso", texto: inativar ? `${cap(cadastro.singular)} inativado.` : `${cap(cadastro.singular)} reativado.` });
      recarregar();
    } else {
      notificar({ tipo: "erro", texto: `Não foi possível alterar a situação do ${cadastro.singular}.` });
    }
  }

  return (
    <TelaDeListagem
      nome={cadastro.plural}
      colunas={COLUNAS}
      carregar={cadastro.carregar}
      idDaLinha={(c) => c.id}
      // Duplo clique e Enter abrem para edição.
      rotaDaLinha={(c) => `${raiz}/${c.id}/editar`}
      // O ícone abre o cadastro (o mesmo que o Enter na linha); o resto vai para o menu de três pontos, com a inativação por último.
      acoes={(c, recarregar) => [
        { id: "abrir", rotulo: `Abrir ${c.nome}`, rotuloDoMenu: "Abrir", icone: <IconeAbrir />, tom: "info", aoClicar: () => void abrir(`${raiz}/${c.id}/editar`) },
        ...(cadastro.rastreavel
          ? [{
              id: "rastrear",
              rotulo: `Rastrear lançamentos de ${c.nome}`,
              rotuloDoMenu: "Rastrear lançamentos",
              icone: <IconeNota />,
              secundaria: true,
              // Só abre o submenu.
              aoClicar: () => {},
              filhos: LANCAMENTOS.map((l) => ({ id: l.lista, rotulo: l.rotulo, icone: l.icone, aoClicar: () => void rastrear(l, c.nome) })),
            }]
          : []),
        { id: "ver", rotulo: `Visualizar ${c.nome}`, rotuloDoMenu: "Visualizar", icone: <IconeOlho />, secundaria: true, aoClicar: () => void abrir(`${raiz}/${c.id}`) },
        { id: "duplicar", rotulo: "Duplicar", icone: <IconeCopiar />, secundaria: true, aoClicar: () => void abrir(`${raiz}/${c.id}/duplicar`) },
        {
          id: "situacao",
          rotulo: c.ativo ? `Inativar ${c.nome}` : `Reativar ${c.nome}`,
          rotuloDoMenu: c.ativo ? "Inativar" : "Reativar",
          icone: c.ativo ? <IconeInativar /> : <IconeReativar />,
          tom: c.ativo ? "perigo" : "sucesso",
          secundaria: true,
          aoClicar: () => void mudarSituacao(c, recarregar),
        },
      ]}
      novo={{ rotulo: cadastro.novo, rota: `${raiz}/novo` }}
      filtrosIniciais={{ ativo: "true" }}
    />
  );
}
