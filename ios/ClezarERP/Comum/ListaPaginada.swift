import Nucleo
import SwiftUI

/// Lista do servidor com busca, rolagem infinita e puxar para atualizar. Cada tela diz a rota e desenha a linha.
struct ListaPaginada<Item: Decodable & Sendable & Identifiable, Cabecalho: View, Linha: View>: View {
    let caminho: String
    var ordenar: String?
    let vazio: String
    var busca = ""
    var filtros: [String] = []
    /// Lista dentro do quadro de uma tabela do iPad: sem cabeçalho próprio e de ponta a ponta.
    var emQuadro = false
    /// Arrastar uma linha para o lado, onde a lista tem abas irmãs.
    var aoArrastar: ((Int) -> Void)?
    /// Vai junto com a lista: some ao rolar para baixo.
    @ViewBuilder var cabecalho: Cabecalho
    @ViewBuilder let linha: (Item) -> Linha

    @Environment(\.repositorio) private var repositorio
    @Environment(\.revisao) private var revisao
    @Environment(ModeloDaSessao.self) private var modelo
    @State private var itens: [Item] = []
    @State private var total = 0
    @State private var pagina = 0
    @State private var carregando = true

    var body: some View {
        List {
            if Cabecalho.self != EmptyView.self && !emQuadro {
                Section {
                    cabecalho
                }
                .listRowBackground(Color.clear)
                .listRowInsets(EdgeInsets())
            }
            ForEach(itens) { item in
                linha(item)
                    .arrastarParaOLado { aoArrastar?($0) }
                    .listRowBackground(Color.cartao)
                    .onAppear { if item.id == itens.last?.id { Task { await carregarMais() } } }
            }
        }
        .scrollContentBackground(.hidden)
        .modifier(EstiloDaLista(tabela: emQuadro))
        .listSectionSpacing(8)
        .scrollDismissesKeyboard(.immediately)
        .overlay {
            if carregando && itens.isEmpty {
                ProgressView()
            } else if itens.isEmpty {
                ContentUnavailableView(vazio, systemImage: "tray")
                    .contentShape(.rect)
                    .arrastarParaOLado { aoArrastar?($0) }
            }
        }
        .refreshable { await recarregar() }
        .task(id: "\(caminho)|\(busca)|\(filtros)|\(revisao)") {
            // Espera a digitação parar antes de buscar.
            if !busca.isEmpty { try? await Task.sleep(for: .milliseconds(300)) }
            guard !Task.isCancelled else { return }
            await recarregar()
        }
    }

    private func recarregar() async {
        pagina = 0
        await buscar(1)
    }

    private func carregarMais() async {
        guard !carregando, itens.count < total else { return }
        await buscar(pagina + 1)
    }

    private func buscar(_ numero: Int) async {
        carregando = true
        defer { carregando = false }
        await modelo.executar {
            let resposta: Pagina<Item> = try await repositorio.pagina(caminho, pagina: numero, busca: busca, ordenar: ordenar,
                                                                    filtros: filtros)
            itens = numero == 1 ? resposta.itens : itens + resposta.itens
            total = resposta.total
            pagina = numero
        }
    }
}

extension ListaPaginada where Cabecalho == EmptyView {
    init(caminho: String, ordenar: String? = nil, vazio: String, busca: String = "",
         @ViewBuilder linha: @escaping (Item) -> Linha) {
        self.init(caminho: caminho, ordenar: ordenar, vazio: vazio, busca: busca, cabecalho: { EmptyView() }, linha: linha)
    }
}

/// Dentro do quadro do iPad as linhas vão de ponta a ponta, coladas no cabeçalho das colunas.
private struct EstiloDaLista: ViewModifier {
    let tabela: Bool

    func body(content: Content) -> some View {
        if tabela {
            content.listStyle(.plain).contentMargins(.top, 0, for: .scrollContent)
        } else {
            content
        }
    }
}
