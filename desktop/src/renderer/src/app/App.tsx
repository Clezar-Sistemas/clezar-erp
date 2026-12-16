import { memo, useEffect, useState } from "react";
import { ConfirmacaoProvider } from "@/shared/ui/Confirmacao";
import { Layout } from "@/app/Layout";
import { deveAbrirComAnimacao } from "@/app/entradaNoSistema";
import { AberturaDoSistema } from "@/app/AberturaDoSistema";
import { UsuarioDasPreferencias } from "@/app/ordemDasColunas";
import { IconeDoModulo } from "@/app/iconesDeModulo";
import { ToastProvider } from "@/shared/ui/Toasts";
import { AtalhosProvider } from "@/app/atalhos";
import { moduloDaRota, pessoaDaRota, rotaCanonica, rotaInicial } from "@/app/modulos";
import { RelatoriosLista } from "@/features/relatorios/RelatoriosLista";
import { HubDoModulo } from "@/features/hub/Hub";
import { NavegacaoProvider, PainelDaAba, useAbas } from "@/app/navegacao";
import { CADASTRO_DE_PRODUTOS } from "@/features/estoque/produtos/cadastro";
import { ProdutosRotas } from "@/features/estoque/produtos/ProdutosRotas";
import { SaldosLista } from "@/features/estoque/movimentacao/SaldosLista";
import { MovimentacoesLista } from "@/features/estoque/movimentacao/MovimentacoesLista";
import { CADASTRO_DE_GRADES } from "@/features/estoque/grades/cadastro";
import { GradesRotas } from "@/features/estoque/grades/GradesRotas";
import { CADASTRO_DE_CATEGORIAS } from "@/features/estoque/categorias/cadastro";
import { CategoriasRotas } from "@/features/estoque/categorias/CategoriasRotas";
import { CadastroComNomeRotas } from "@/features/estoque/CadastroComNomeRotas";
import { CADASTRO_DE_COLECOES } from "@/features/estoque/colecoes/cadastro";
import { CADASTRO_DE_COMPOSICOES } from "@/features/estoque/composicoes/cadastro";
import { CADASTRO_DE_SELOS } from "@/features/estoque/selos/cadastro";
import { SelosRotas } from "@/features/estoque/selos/SelosRotas";
import { GerarCatalogo } from "@/features/estoque/catalogo/GerarCatalogo";
import { ModelosRotas } from "@/features/estoque/catalogo/ModelosRotas";
import { CADASTRO_DE_MODELOS, ROTA_DE_GERAR_CATALOGO } from "@/features/estoque/catalogo/cadastro";
import { CADASTRO_DE_MARCAS } from "@/features/estoque/marcas/cadastro";
import { CADASTRO_DE_OPERADORAS } from "@/features/financeiro/operadoras/cadastro";
import { CADASTRO_DE_CLIENTES } from "@/features/pessoas/clientes/cadastro";
import { CADASTRO_DE_FORNECEDORES } from "@/features/pessoas/fornecedores/cadastro";
import { PessoasRotas } from "@/features/pessoas/PessoasRotas";
import { CADASTRO_DE_REVENDEDORES } from "@/features/pessoas/revendedores/cadastro";
import { CADASTRO_DE_CATEGORIAS_FINANCEIRAS } from "@/features/financeiro/categorias/cadastro";
import { CategoriasFinanceirasRotas } from "@/features/financeiro/categorias/CategoriasFinanceirasRotas";
import { CADASTRO_DE_CONTAS_BANCARIAS } from "@/features/financeiro/contas/cadastro";
import { ContasBancariasRotas } from "@/features/financeiro/contas/ContasBancariasRotas";
import { CriarEmLote } from "@/features/estoque/lote/CriarEmLote";
import { EncomendasLista } from "@/features/encomendas/registros/EncomendasLista";
import { NovaEncomendaNaAba } from "@/features/encomendas/registros/NovaEncomendaNaAba";
import { EmAbertoPorRevendedor } from "@/features/fichas/registros/EmAbertoPorRevendedor";
import { FichasLista } from "@/features/fichas/registros/FichasLista";
import { NovaFichaNaAba } from "@/features/fichas/registros/NovaFichaNaAba";
import { AvisosDeWhatsapp } from "@/app/AvisosDeWhatsapp";
import { WhatsappTela } from "@/app/WhatsappTela";
import { ConfiguracoesDaEmpresa } from "@/app/ConfiguracoesDaEmpresa";
import { NovaVendaNaAba } from "@/features/vendas/registros/NovaVendaNaAba";
import { VendasLista } from "@/features/vendas/registros/VendasLista";
import { VendasPorProduto } from "@/features/vendas/registros/VendasPorProduto";
import { ResumoDeVendas } from "@/features/vendas/registros/ResumoDeVendas";
import { PosicaoDoEstoque } from "@/features/estoque/posicao/PosicaoDoEstoque";
import { EditarProdutosEmLote } from "@/features/estoque/edicao-em-lote/EditarProdutosEmLote";
import { EspelhosDeImpressao } from "@/features/impressao/EspelhosDeImpressao";
import { VisualizadorDeImpressao } from "@/shared/impressao/VisualizadorDeImpressao";
import { Inventario } from "@/features/estoque/inventario/Inventario";
import { HistoricoDoCliente } from "./HistoricoDoCliente";
import { SeletorDeClienteDaVenda } from "./SeletorDeClienteDaVenda";
import { ComprasLista } from "@/features/compras/registros/ComprasLista";
import { ComprasPorFornecedor } from "@/features/compras/registros/ComprasPorFornecedor";
import { DetalheDaCompraNaAba } from "@/features/compras/registros/DetalheDaCompraNaAba";
import { NovaCompraNaAba } from "@/features/compras/registros/NovaCompraNaAba";
import { CADASTRO_DE_CONDICOES_DE_PAGAMENTO } from "@/features/compras/condicoes/cadastro";
import { CondicoesDePagamentoRotas } from "@/features/compras/condicoes/CondicoesDePagamentoRotas";
import { CADASTRO_DE_MEIOS } from "@/features/financeiro/meios/cadastro";
import { MeiosRotas } from "@/features/financeiro/meios/MeiosRotas";
import { ContasAPagarLista, ContasAReceberLista } from "@/features/financeiro/titulos/ListaDeTitulos";
import { NovoTituloNaAba } from "@/features/financeiro/titulos/NovoTituloNaAba";
import { ExtratoLista } from "@/features/financeiro/extrato/ExtratoLista";
import { SaldosDasContas } from "@/features/financeiro/extrato/SaldosDasContas";
import { ContasRecorrentesRotas } from "@/features/financeiro/recorrentes/ContasRecorrentesRotas";
import { CADASTRO_DE_CONTAS_RECORRENTES } from "@/features/financeiro/recorrentes/cadastro";
import { GerarContasRecorrentes } from "@/features/financeiro/recorrentes/GerarContasRecorrentes";
import { ResultadoPorCategoria } from "@/features/financeiro/consultas/ResultadoPorCategoria";
import { ConciliacaoLista } from "@/features/financeiro/conciliacao/ConciliacaoLista";
import { AgendaDoCartao } from "@/features/financeiro/consultas/AgendaDoCartao";
import { FluxoDeCaixa } from "@/features/financeiro/consultas/FluxoDeCaixa";
import { CADASTRO_DE_EMPRESAS, CADASTRO_DE_MINHAS_EMPRESAS } from "@/features/administracao/empresas/cadastro";
import { EmpresasRotas, MinhasEmpresasRotas } from "@/features/administracao/empresas/EmpresasRotas";
import { CADASTRO_DE_USUARIOS } from "@/features/administracao/usuarios/cadastro";
import { UsuariosRotas } from "@/features/administracao/usuarios/UsuariosRotas";
import { CADASTRO_DE_INTEGRACOES } from "@/features/administracao/integracoes/cadastro";
import { IntegracoesRotas } from "@/features/administracao/integracoes/IntegracoesRotas";
import { AuditoriaTela } from "@/features/auditoria/AuditoriaTela";
import { JobsTela } from "@/features/administracao/jobs/JobsTela";
import { CalendarioDeEntregas } from "@/features/encomendas/calendario/CalendarioDeEntregas";
import { paraIso } from "@/features/encomendas/calendario/calendario";
import { TelaDeProducao } from "@/features/encomendas/producao/TelaDeProducao";
import { ROTA_DA_PRODUCAO } from "@/features/encomendas/producao/useAbrirProducao";
import { FilaDeProducao } from "@/features/encomendas/painel/FilaDeProducao";
import { PainelDeVendas } from "@/features/vendas/painel/PainelDeVendas";
import { LeituraDoPeriodo } from "@/features/financeiro/painel/LeituraDoPeriodo";
import { ExemploPadroes } from "@/features/hub/ExemploPadroes";
import { consultaDoDocumentoDaVenda } from "@/app/ConsultaDoDocumentoDaVenda";
import { EntregaDeEncomendaNaAba } from "@/app/entrega/EntregaDeEncomendaNaAba";
import { useServidorDisponivel } from "@/app/useServidorDisponivel";
import { useVersaoExigida } from "@/app/useVersaoExigida";
import { AbrindoOSistema, Inicio, Login, ModuloEmBreve, SelecionarEmpresa, TrocarSenha } from "@/features/hub/Telas";
import { AtualizacaoObrigatoria, SemConexao } from "@/features/hub/TelasDeManutencao";
import type { EstadoSessao } from "@comum/tipos";

const DESENVOLVIMENTO = import.meta.env.DEV;

/** Telas de cadastro de pessoa (a mesma tela, com os textos e a API de cada cadastro). */
const CADASTROS_DE_PESSOA = [CADASTRO_DE_CLIENTES, CADASTRO_DE_REVENDEDORES, CADASTRO_DE_FORNECEDORES];

/** Telas de cadastro com nome (a mesma tela, com os textos e a API de cada cadastro). */
const CADASTROS_COM_NOME = [CADASTRO_DE_MARCAS, CADASTRO_DE_COLECOES, CADASTRO_DE_COMPOSICOES, CADASTRO_DE_OPERADORAS];

/** Os painéis do Início, montados aqui porque uma feature não importa de outra. */
function abasDoInicio() {
  const hoje = paraIso(new Date());
  return [
    { id: "principal", rotulo: "Principal", modulo: "inicio", icone: <IconeDoModulo id="inicio" />, conteudo: <CalendarioDeEntregas /> },
    { id: "producao", rotulo: "Produção", modulo: "encomendas", icone: <IconeDoModulo id="encomendas" />, conteudo: <FilaDeProducao /> },
    { id: "vendas", rotulo: "Vendas", modulo: "vendas", icone: <IconeDoModulo id="vendas" />, conteudo: <PainelDeVendas hoje={hoje} /> },
    { id: "financeiro", rotulo: "Financeiro", modulo: "financeiro", icone: <IconeDoModulo id="financeiro" />, conteudo: <LeituraDoPeriodo hoje={hoje} /> },
  ];
}

export function App() {
  return (
    <ToastProvider>
      <ConfirmacaoProvider>
        <AtalhosProvider>
          <Sessao />
        </AtalhosProvider>
        <VisualizadorDeImpressao />
      </ConfirmacaoProvider>
    </ToastProvider>
  );
}

function Sessao() {
  const [estado, setEstado] = useState<EstadoSessao | null>(null);
  const [abrindo, setAbrindo] = useState(false);

  useEffect(() => {
    let atual: EstadoSessao | null = null;
    const receber = (novo: EstadoSessao) => {
      if (deveAbrirComAnimacao(atual, novo)) setAbrindo(true);
      atual = novo;
      setEstado(novo);
    };
    void window.clezar.sessao.estado().then(receber);
    return window.clezar.sessao.aoMudar(receber);
  }, []);

  const servidorNoAr = useServidorDisponivel(estado?.servidor ?? null, Boolean(estado && !estado.autenticado));

  const versao = useVersaoExigida(estado?.servidor ?? null, estado?.autenticado ?? false);

  if (!estado) return <AbrindoOSistema />;

  let tela;
  if (versao.exigida) {
    tela = <AtualizacaoObrigatoria situacao={versao.exigida} />;
  } else if (!estado.autenticado && (!servidorNoAr || !versao.respondida)) {
    tela = <SemConexao />;
  } else if (!estado.autenticado) {
    tela = <Login />;
  } else if (estado.deveTrocarSenha) {
    tela = <TrocarSenha />;
  } else if (!estado.administrador && !estado.empresaAtivaId) {
    tela = <SelecionarEmpresa estado={estado} />;
  } else {
    tela = (
      // A navegação recomeça no Início (ou na Administração, para o administrador) a cada troca de empresa ou de usuário.
      <NavegacaoProvider key={`${estado.usuarioLogin}:${estado.empresaAtivaId}`} inicial={rotaInicial(estado.administrador)}>
        <AreaLogada estado={estado} aoTrocarEmpresa={(id) => void window.clezar.sessao.selecionarEmpresa(id)} />
      </NavegacaoProvider>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <div className="min-h-0 flex-1">{tela}</div>
      {abrindo && <AberturaDoSistema aoTerminar={() => setAbrindo(false)} />}
    </div>
  );
}

function AreaLogada({ estado, aoTrocarEmpresa }: { estado: EstadoSessao; aoTrocarEmpresa: (empresaId: string) => void }) {
  const { abas, ativaId } = useAbas();

  return (
    <UsuarioDasPreferencias.Provider value={estado.usuarioLogin}>
      <Layout estado={estado} aoTrocarEmpresa={aoTrocarEmpresa} aoSair={() => void window.clezar.sessao.sair()} desenvolvimento={DESENVOLVIMENTO}>
        {/* Todas as abas ficam montadas (escondidas as inativas): trocar de aba não perde filtros nem formulários. */}
        {abas.map((aba) => (
          <PainelDaAba key={aba.id} abaId={aba.id}>
            {/* Quem não rola: as telas cheias (consulta, impressão) se prendem a ele, sobre o conteúdo da aba. */}
            <div hidden={aba.id !== ativaId} data-anfitriao-de-tela="" data-ativa={aba.id === ativaId} className="relative h-full">
              <div data-modulo={moduloDaRota(aba.rota)?.id} className="relative h-full overflow-auto [scrollbar-gutter:stable] area-da-aba bg-fundo-suave">
                <Conteudo rota={aba.rota} estado={estado} />
              </div>
            </div>
          </PainelDaAba>
        ))}
        {/* O administrador da plataforma não tem empresa, então não tem números nem mensagens. */}
        {!estado.administrador && <AvisosDeWhatsapp />}
      </Layout>
    </UsuarioDasPreferencias.Provider>
  );
}

const Conteudo = memo(function Conteudo({ rota, estado }: { rota: string; estado: EstadoSessao }) {
  const modulo = moduloDaRota(rota);
  const relatorio = rotaCanonica(rota);
  if (rota === "whatsapp") return <WhatsappTela />;
  if (rota === "relatorios/cadastro") return <RelatoriosLista />;
  if (CADASTRO_DE_EMPRESAS.ehRota(rota)) return <EmpresasRotas />;
  // Escolher a empresa ativa de novo traz a sessão atualizada (nome, logo e cor) sem mexer nas abas.
  if (CADASTRO_DE_MINHAS_EMPRESAS.ehRota(rota)) return <MinhasEmpresasRotas aoSalvar={() => void (estado.empresaAtivaId && window.clezar.sessao.selecionarEmpresa(estado.empresaAtivaId))} />;
  if (CADASTRO_DE_USUARIOS.ehRota(rota)) return <UsuariosRotas />;
  if (CADASTRO_DE_INTEGRACOES.ehRota(rota)) return <IntegracoesRotas />;
  if (rota === "administracao/jobs") return <JobsTela />;
  if (rota === "empresa/auditoria") return <AuditoriaTela />;
  const cadastro = CADASTROS_DE_PESSOA.find((c) => c.ehRota(rota));
  if (cadastro) return <PessoasRotas cadastro={cadastro} historico={cadastro === CADASTRO_DE_CLIENTES ? (id) => <HistoricoDoCliente clienteId={id} /> : undefined} />;
  if (CADASTRO_DE_GRADES.ehRota(rota)) return <GradesRotas />;
  if (CADASTRO_DE_SELOS.ehRota(rota)) return <SelosRotas />;
  if (CADASTRO_DE_MODELOS.ehRota(rota)) return <ModelosRotas />;
  // A rota pode trazer os produtos marcados na lista; a `key` recomeça a tela quando mudam.
  if (rota === ROTA_DE_GERAR_CATALOGO || rota.startsWith(`${ROTA_DE_GERAR_CATALOGO}/`)) {
    return <GerarCatalogo key={rota} produtosIniciais={rota.slice(ROTA_DE_GERAR_CATALOGO.length + 1).split(",").filter(Boolean)} />;
  }
  if (CADASTRO_DE_PRODUTOS.ehRota(rota)) return <ProdutosRotas />;
  if (rota === "estoque/editar-produtos-em-lote") return <EditarProdutosEmLote />;
  if (rota === "empresa/espelhos-de-impressao") return <EspelhosDeImpressao />;
  if (rota === "estoque/criar-produtos-em-lote") return <CriarEmLote />;
  if (rota === "estoque/saldos") return <SaldosLista />;
  if (rota === "estoque/movimentacoes") return <MovimentacoesLista />;
  if (rota === "estoque/inventario") return <Inventario />;
  if (CADASTRO_DE_CATEGORIAS.ehRota(rota)) return <CategoriasRotas />;
  const cadastroComNome = CADASTROS_COM_NOME.find((c) => c.ehRota(rota));
  if (cadastroComNome) return <CadastroComNomeRotas cadastro={cadastroComNome} />;
  if (CADASTRO_DE_CONTAS_BANCARIAS.ehRota(rota)) return <ContasBancariasRotas />;
  if (CADASTRO_DE_CONTAS_RECORRENTES.ehRota(rota)) return <ContasRecorrentesRotas />;
  if (rota === "financeiro/gerar-contas-recorrentes") return <GerarContasRecorrentes />;
  if (relatorio === "relatorios/resultado-por-categoria") return <ResultadoPorCategoria />;
  if (CADASTRO_DE_CATEGORIAS_FINANCEIRAS.ehRota(rota)) return <CategoriasFinanceirasRotas />;
  if (CADASTRO_DE_CONDICOES_DE_PAGAMENTO.ehRota(rota)) return <CondicoesDePagamentoRotas />;
  // As operações "nova" podem vir com a pessoa escolhida (abertas pelo WhatsApp). A `key` recomeça a tela quando ela muda.
  if (rota === "encomendas/encomendas/nova" || rota.startsWith("encomendas/encomendas/nova/")) {
    const clienteId = pessoaDaRota(rota, "encomendas/encomendas/nova");
    return <NovaEncomendaNaAba key={rota} seletorDeCliente={(aoEscolher) => <SeletorDeClienteDaVenda clienteInicial={clienteId} aoEscolher={aoEscolher} />} />;
  }
  if (rota === "encomendas/encomendas") return <EncomendasLista />;
  if (rota === ROTA_DA_PRODUCAO) return <TelaDeProducao />;
  if (rota === "fichas/fichas/nova" || rota.startsWith("fichas/fichas/nova/")) return <NovaFichaNaAba key={rota} revendedorInicial={pessoaDaRota(rota, "fichas/fichas/nova")} />;
  if (rota === "fichas/fichas") return <FichasLista />;
  if (relatorio === "relatorios/fichas-em-aberto") return <EmAbertoPorRevendedor />;
  if (rota === "vendas/vendas/nova" || rota.startsWith("vendas/vendas/nova/")) {
    const clienteId = pessoaDaRota(rota, "vendas/vendas/nova");
    return <NovaVendaNaAba key={rota} seletorDeCliente={(aoEscolher) => <SeletorDeClienteDaVenda clienteInicial={clienteId} aoEscolher={aoEscolher} />} />;
  }
  if (relatorio === "vendas/entregar-encomenda" || relatorio.startsWith("vendas/entregar-encomenda/")) {
    return <EntregaDeEncomendaNaAba key={relatorio} encomendaId={pessoaDaRota(relatorio, "vendas/entregar-encomenda")} />;
  }
  if (rota === "vendas/vendas") return <VendasLista consultaDoDocumento={consultaDoDocumentoDaVenda} />;
  if (relatorio === "relatorios/vendas-por-produto") return <VendasPorProduto />;
  if (relatorio === "relatorios/resumo-de-vendas") return <ResumoDeVendas />;
  if (relatorio === "relatorios/posicao-do-estoque") return <PosicaoDoEstoque />;
  if (rota === "compras/compras/nova") return <NovaCompraNaAba />;
  if (rota === "compras/compras") return <ComprasLista />;
  if (rota.startsWith("compras/compras/")) return <DetalheDaCompraNaAba key={rota} compraId={rota.slice("compras/compras/".length)} />;
  if (relatorio === "relatorios/compras-por-fornecedor") return <ComprasPorFornecedor />;
  if (CADASTRO_DE_MEIOS.ehRota(rota)) return <MeiosRotas />;
  if (rota === "financeiro/contas-a-receber/novo") return <NovoTituloNaAba lado="receber" />;
  if (rota === "financeiro/contas-a-pagar/novo") return <NovoTituloNaAba lado="pagar" />;
  if (rota === "financeiro/contas-a-receber") return <ContasAReceberLista />;
  if (rota === "financeiro/contas-a-pagar") return <ContasAPagarLista />;
  if (rota === "financeiro/saldos") return <SaldosDasContas />;
  if (rota === "financeiro/extrato") return <ExtratoLista />;
  if (rota === "financeiro/conciliacao") return <ConciliacaoLista />;
  if (rota === "financeiro/fluxo-de-caixa") return <FluxoDeCaixa />;
  if (rota === "financeiro/agenda-do-cartao") return <AgendaDoCartao />;
  if (rota === "empresa" && modulo) return <ConfiguracoesDaEmpresa modulo={modulo} />;
  if (modulo?.id === rota && modulo.frentes) return <HubDoModulo key={modulo.id} modulo={modulo} />;
  return (
    <div className="p-6">
      {rota === "inicio" && <Inicio abas={abasDoInicio()} />}
      {rota === "exemplo" && DESENVOLVIMENTO && estado.administrador && <ExemploPadroes />}
      {rota !== "inicio" && rota !== "exemplo" && <ModuloEmBreve nome={modulo?.rotulo ?? rota} />}
    </div>
  );
});
