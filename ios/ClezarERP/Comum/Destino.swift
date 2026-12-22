import Nucleo
import SwiftUI

/// Para onde uma linha leva. Com o caminho em mãos, tocar na aba de novo volta ao começo.
enum Destino: Hashable {
    case encomenda(UUID), venda(UUID), ficha(UUID)
    case produto(id: UUID, nome: String, referencia: String, varejo: Decimal, atacado: Decimal)
    case clientes, revendedores, contas, produtos
    case pessoa(caminho: String, id: UUID)
    case ajustarEstoque, producao, whatsapp
    case conversa(Conversa)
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
            case .produto(let id, let nome, _, _, _):
                DetalheDoProdutoView(id: id, nome: nome)
            case .produtos: ProdutosSoltos()
            case .pedidos(let tipo): ListaDePedidos(tipo: .constant(tipo), comEscolha: false)
            case .clientes: PessoasView(titulo: "Clientes", caminho: "api/vendas/clientes", permiteCriar: true).tint(Modulo.cadastros.tinta)
            case .revendedores: PessoasView(titulo: "Revendedores", caminho: "api/fichas/revendedores", permiteCriar: true).tint(Modulo.fichas.tinta)
            case .contas: ContasView().tint(Modulo.financeiro.tinta)
            case .pessoa(let caminho, let id): DetalheDaPessoaView(caminho: caminho, id: id)
            case .ajustarEstoque: AjustarEstoqueView().tint(Modulo.estoque.tinta)
            case .producao: ProducaoView().tint(Modulo.encomendas.tinta)
            case .whatsapp: ConversasView().tint(Modulo.whatsapp.tinta)
            case .conversa(let conversa): ConversaView(conversa: conversa).tint(Modulo.whatsapp.tinta)
            case .emConstrucao(let titulo, let icone): EmConstrucaoView(titulo: titulo, icone: icone)
            }
        }
    }
}

/// A pilha de uma aba: tocar nela de novo volta à raiz; já na raiz, a tela fica como está (salvo `aoTocarDeNovo`).
struct PilhaDaAba<Raiz: View>: View {
    /// No iPhone, a barra com a empresa e o usuário (só na aba Mais).
    var comTopo = false
    /// Tocar na aba já aberta, sem nada empilhado.
    var aoTocarDeNovo: (() -> Void)?
    @ViewBuilder let raiz: Raiz
    @Environment(\.voltarAoTopo) private var voltar
    @Environment(\.telaAmpla) private var ampla
    @State private var caminho: [Destino] = []

    var body: some View {
        NavigationStack(path: $caminho) {
            raiz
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
            else { aoTocarDeNovo?() }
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

/// A lista de produtos aberta fora da aba dela.
private struct ProdutosSoltos: View {
    @State private var porTamanho = false

    var body: some View { ListaDeProdutos(porTamanho: $porTamanho) }
}
