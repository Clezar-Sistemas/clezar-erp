import Nucleo
import SwiftUI

/// Para onde uma linha leva. Com o caminho em mãos, tocar na aba de novo volta ao começo.
enum Destino: Hashable {
    case encomenda(UUID), venda(UUID), ficha(UUID)
    case produto(id: UUID, nome: String, referencia: String, varejo: Decimal, atacado: Decimal)
    case clientes, revendedores, contas, produtos
    case pedidos(TipoDePedido)
    case emConstrucao(String, icone: String)
}

private struct Destinos: ViewModifier {
    func body(content: Content) -> some View {
        content.navigationDestination(for: Destino.self) { destino in
            switch destino {
            case .encomenda(let id): DetalheDaEncomendaView(id: id)
            case .venda(let id): DetalheDaVendaView(id: id)
            case .ficha(let id): DetalheDaFichaView(id: id)
            case .produto(let id, let nome, let referencia, let varejo, let atacado):
                DetalheDoProdutoView(id: id, nome: nome, referencia: referencia, varejo: varejo, atacado: atacado)
            case .produtos: ListaDeProdutos()
            case .pedidos(let tipo): ListaDePedidos(tipo: .constant(tipo), comEscolha: false)
            case .clientes: PessoasView(titulo: "Clientes", caminho: "api/vendas/clientes", permiteCriar: true).tint(Modulo.cadastros.tinta)
            case .revendedores: PessoasView(titulo: "Revendedores", caminho: "api/fichas/revendedores").tint(Modulo.fichas.tinta)
            case .contas: ContasView().tint(Modulo.financeiro.tinta)
            case .emConstrucao(let titulo, let icone): EmConstrucaoView(titulo: titulo, icone: icone)
            }
        }
    }
}

/// A pilha de uma aba: título grande que recolhe ao rolar e volta ao começo quando a aba é tocada de novo.
struct PilhaDaAba<Raiz: View>: View {
    /// No iPhone, a barra com a empresa e o usuário (só na aba Mais).
    var comTopo = false
    /// Tocar na aba já aberta, sem nada empilhado. Sem isto, a tela volta ao alto.
    var aoTocarDeNovo: (() -> Void)?
    @ViewBuilder let raiz: Raiz
    @Environment(\.voltarAoTopo) private var voltar
    @Environment(\.telaAmpla) private var ampla
    @State private var caminho: [Destino] = []
    @State private var topo = 0

    var body: some View {
        NavigationStack(path: $caminho) {
            raiz
                .id(topo)
                .transition(.opacity)
                .safeAreaInset(edge: .top, spacing: 0) {
                    if !ampla, comTopo {
                        HStack {
                            EmpresaDoTopo()
                            Spacer()
                            MenuDoUsuario(comNome: true)
                        }
                        .padding(.horizontal, 16)
                        .padding(.vertical, 8)
                        .background(Color.cartao)
                        .overlay(alignment: .bottom) { Color.bordaCampo.frame(height: 0.5) }
                    }
                }
                .toolbarVisibility(.hidden, for: .navigationBar)
                .modifier(Destinos())
        }
        .onChange(of: voltar) {
            if !caminho.isEmpty { caminho = [] }
            else if let aoTocarDeNovo { aoTocarDeNovo() }
            else { withAnimation(.rapida) { topo += 1 } }
        }
    }
}

struct EmConstrucaoView: View {
    let titulo: String
    let icone: String

    var body: some View {
        ContentUnavailableView {
            Label { Text(titulo) } icon: { Icone(icone, tamanho: 48) }
        } description: {
            Text("Esta tela chega numa próxima etapa.")
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color.fundo.ignoresSafeArea())
    }
}
