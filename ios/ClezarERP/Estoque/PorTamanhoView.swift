import Nucleo
import SwiftUI

/// "O que tem no 4?": escolhe o tamanho, marca os produtos e manda para o cliente.
struct PorTamanhoView<Cabecalho: View>: View {
    @ViewBuilder let cabecalho: Cabecalho

    @Environment(\.repositorio) private var repositorio
    @Environment(\.revisao) private var revisao
    @Environment(\.openURL) private var abrir
    @Environment(ModeloDaSessao.self) private var modelo
    @State private var saldos: [SaldoDoProduto] = []
    @State private var precos: [UUID: Decimal] = [:]
    @State private var carregando = true
    @State private var grade: String?
    @State private var tamanho: String?
    @State private var marcados: Set<UUID> = []
    @State private var preparando = false
    @State private var envio: Envio?

    private struct Envio: Identifiable {
        let id = UUID()
        let itens: [Any]
    }

    private var grades: [String] { Disponibilidade.grades(saldos) }
    private var tamanhos: [String] { Disponibilidade.tamanhos(saldos, grade: grade) }
    private var achados: [SaldoDoProduto] { tamanho.map { Disponibilidade.produtos(saldos, tamanho: $0, grade: grade) } ?? [] }

    private var comPeca: [SaldoDoProduto] { achados.filter { $0.livres(no: tamanho ?? "") > 0 } }

    var body: some View {
        List {
            Section {
                VStack(alignment: .leading, spacing: 10) {
                    cabecalho
                    if grades.count > 1 {
                        Abas(opcoes: [(valor: String?.none, nome: "Todas")] + grades.map { (valor: $0, nome: $0) }, escolhida: $grade)
                    }
                    Abas(opcoes: tamanhos.map { (valor: String?.some($0), nome: $0) }, escolhida: $tamanho)
                    if tamanho != nil, !achados.isEmpty {
                        HStack {
                            Text(achados.count == 1 ? "1 produto" : "\(achados.count) produtos")
                                .foregroundStyle(Color.suave)
                            Spacer()
                            Button(marcados.isEmpty ? "Marcar todos" : "Limpar") {
                                marcados = marcados.isEmpty ? Set((comPeca.isEmpty ? achados : comPeca).map(\.id)) : []
                            }
                            .buttonStyle(.borderless)
                        }
                        .font(.subheadline)
                        .padding(.horizontal, 12)
                    }
                }
                .textCase(nil)
            }
            .listRowBackground(Color.clear)
            .listRowInsets(EdgeInsets())

            ForEach(achados) { linha($0) }
        }
        .scrollContentBackground(.hidden)
        .contentMargins(.top, 0, for: .scrollContent)
        .overlay {
            if carregando && saldos.isEmpty {
                ProgressView()
            } else if tamanho == nil && !saldos.isEmpty {
                ContentUnavailableView("Escolha um tamanho", systemImage: "hand.tap")
                    .allowsHitTesting(false)
            }
        }
        .safeAreaInset(edge: .bottom, spacing: 0) { if !marcados.isEmpty { rodape } }
        .onChange(of: grade) { if let tamanho, !tamanhos.contains(tamanho) { self.tamanho = nil } }
        .onChange(of: tamanho) { marcados = [] }
        .task(id: revisao) { await carregar() }
        .refreshable { await carregar() }
        .sheet(item: $envio) { Compartilhar(itens: $0.itens).presentationDetents([.medium, .large]) }
    }

    private func linha(_ p: SaldoDoProduto) -> some View {
        let marcado = marcados.contains(p.id)
        return Button {
            if marcado { marcados.remove(p.id) } else { marcados.insert(p.id) }
        } label: {
            HStack(spacing: 12) {
                Image(systemName: marcado ? "checkmark.circle.fill" : "circle")
                    .font(.title3)
                    .foregroundStyle(marcado ? Modulo.whatsapp.cor : Color.suave)
                FotoDoProduto(endereco: p.imagemUrl, lado: 64)
                VStack(alignment: .leading, spacing: 3) {
                    Text(p.produto).font(.body.weight(.medium))
                    Text(p.referencia).font(.caption).foregroundStyle(Color.suave)
                    HStack {
                        Text(precos[p.id].map { Dinheiro.formatar($0) } ?? "").font(.body.weight(.semibold))
                        Spacer(minLength: 8)
                        let livres = p.livres(no: tamanho ?? "")
                        Text(livres > 0 ? "\(livres) un." : "sem estoque")
                            .font(.subheadline.weight(.medium))
                            .foregroundStyle(livres > 0 ? Color.suave : .red)
                    }
                }
            }
            .foregroundStyle(Color.texto)
        }
        .listRowBackground(Color.cartao)
        .sensoryFeedback(.selection, trigger: marcado)
        .accessibilityAddTraits(marcado ? .isSelected : [])
    }

    private var rodape: some View {
        HStack(spacing: 10) {
            Button { Task { await enviar(comFotos: false) } } label: {
                Label("Texto", systemImage: "text.bubble")
                    .font(.headline)
                    .foregroundStyle(Color.texto)
                    .frame(minWidth: 96, minHeight: 52)
                    .background(Color.fundo, in: .capsule)
            }
            Button { Task { await enviar(comFotos: true) } } label: {
                Group {
                    if preparando { ProgressView().tint(.white) }
                    else { Label("Enviar fotos (\(marcados.count))", systemImage: "paperplane.fill").font(.headline) }
                }
                .foregroundStyle(.white)
                .frame(maxWidth: .infinity, minHeight: 52)
                .background(Modulo.whatsapp.cor, in: .capsule)
            }
        }
        .buttonStyle(.plain)
        .disabled(preparando)
        .padding(.horizontal, 16)
        .padding(.vertical, 10)
        .background(Color.cartao)
    }

    /// "Texto" abre o WhatsApp com a lista escrita; "fotos" passa pela folha do sistema, onde se escolhe o WhatsApp.
    private func enviar(comFotos: Bool) async {
        guard let tamanho else { return }
        preparando = true
        defer { preparando = false }
        var itens: [(nome: String, preco: Decimal)] = []
        var fotos: [UIImage] = []
        let escolhidos = achados.filter { marcados.contains($0.id) }
        let deuCerto = await modelo.executar {
            for p in escolhidos {
                // O preço pode mudar por tamanho; o da venda é o certo.
                let venda: [ProdutoParaVenda] = try await repositorio.obter("api/vendas/produtos",
                                                                          [URLQueryItem(name: "busca", value: p.referencia)])
                let preco = venda.first { $0.produtoId == p.id }?.tamanhos.first { $0.tamanho == tamanho }?.precoVarejo
                    ?? precos[p.id] ?? 0
                itens.append((p.produto, preco))
                if comFotos, let foto = await FotoParaEnviar.montar(endereco: p.imagemUrl, nome: p.produto,
                                                                    detalhe: "Tamanho \(tamanho) · \(Dinheiro.formatar(preco))") {
                    fotos.append(foto)
                }
            }
        }
        guard deuCerto else { return }
        let mensagem = Disponibilidade.mensagem(tamanho: tamanho, itens: itens,
                                                todosComPeca: escolhidos.allSatisfy { $0.livres(no: tamanho) > 0 })
        if comFotos, !fotos.isEmpty {
            // Quem não tem foto vai escrito junto.
            envio = Envio(itens: fotos.count == escolhidos.count ? fotos : fotos + [mensagem])
        } else {
            var endereco = URLComponents(string: "https://wa.me/")
            endereco?.queryItems = [URLQueryItem(name: "text", value: mensagem)]
            if let url = endereco?.url { abrir(url) }
        }
    }

    private func carregar() async {
        carregando = true
        defer { carregando = false }
        await modelo.executar {
            saldos = try await todos("api/estoque/saldos")
            let produtos: [ProdutoResumo] = try await todos("api/estoque/produtos")
            precos = Dictionary(produtos.map { ($0.id, $0.precoVarejo) }, uniquingKeysWith: { a, _ in a })
        }
    }

    private func todos<Item: Decodable & Sendable>(_ caminho: String) async throws -> [Item] {
        var achados: [Item] = []
        for numero in 1...20 {
            let pagina: Pagina<Item> = try await repositorio.pagina(caminho, pagina: numero, tamanho: 100)
            achados += pagina.itens
            if achados.count >= pagina.total || pagina.itens.isEmpty { break }
        }
        return achados
    }
}
