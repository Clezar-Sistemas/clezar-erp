import Nucleo
import SwiftUI

/// A linha de lançar item do desktop: Produto, Tamanho, Qtd. e o "+".
struct LancarItem: View {
    @Binding var carrinho: Carrinho

    @Environment(\.repositorio) private var repositorio
    @Environment(ModeloDaSessao.self) private var modelo
    @State private var busca = ""
    @State private var produtos: [ProdutoParaVenda] = []
    @State private var produto: ProdutoParaVenda?
    @State private var tamanho: ProdutoParaVenda.Tamanho?
    @State private var quantidade = "1"

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .bottom, spacing: 10) {
                campo("Produto") { campoDeProduto }
                campo("Tamanho") { escolhaDoTamanho }.frame(width: 110)
                campo("Qtd.") {
                    TextField("1", text: $quantidade)
                        .keyboardType(.numberPad)
                        .multilineTextAlignment(.trailing)
                        .campoDoDesktop()
                }
                .frame(width: 70)
                Button(action: adicionar) {
                    Icone("icone-mais", tamanho: 20)
                        .foregroundStyle(.white)
                        .frame(width: 48, height: 48)
                        .background(.tint.opacity(tamanho == nil ? 0.45 : 1), in: .rect(cornerRadius: 12))
                }
                .buttonStyle(.plain)
                .disabled(tamanho == nil)
                .accessibilityLabel("Adicionar item")
            }
            if produto == nil && !produtos.isEmpty { resultados }
        }
        .task(id: busca) {
            guard !busca.isEmpty, produto == nil else {
                produtos = []
                return
            }
            try? await Task.sleep(for: .milliseconds(300))
            guard !Task.isCancelled else { return }
            await modelo.executar {
                produtos = try await repositorio.obter("api/vendas/produtos", [URLQueryItem(name: "busca", value: busca)])
            }
        }
    }

    private func campo(_ rotulo: String, @ViewBuilder _ conteudo: () -> some View) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(rotulo.uppercased()).font(.caption.weight(.bold)).tracking(0.6).foregroundStyle(Color.suave)
            conteudo()
        }
    }

    private var campoDeProduto: some View {
        HStack(spacing: 8) {
            Icone("icone-busca", tamanho: 18).foregroundStyle(Color.suave)
            if let produto {
                Text("\(produto.referencia) · \(produto.nome)").lineLimit(1)
                Spacer(minLength: 0)
                Button { limpar() } label: { Icone("icone-fechar", tamanho: 16).frame(width: 32, height: 32) }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Trocar produto")
            } else {
                TextField("Nome ou referência", text: $busca).autocorrectionDisabled()
            }
        }
        .campoDoDesktop()
    }

    private var escolhaDoTamanho: some View {
        Menu {
            ForEach(produto?.tamanhos ?? []) { opcao in
                Button("\(opcao.tamanho) · \(opcao.disponivel) pç") { tamanho = opcao }
            }
        } label: {
            HStack {
                Text(tamanho?.tamanho ?? "").foregroundStyle(Color.texto)
                Spacer(minLength: 0)
                Image(systemName: "chevron.down").font(.caption).foregroundStyle(Color.suave)
            }
            .campoDoDesktop()
        }
        .disabled(produto == nil)
        .accessibilityLabel("Tamanho")
    }

    /// A lista do desktop: referência, descrição com os tamanhos, preço e estoque.
    private var resultados: some View {
        VStack(spacing: 0) {
            colunas(Text("Ref."), Text("Descrição"), Text("Preço"), Text("Estoque"))
                .font(.caption)
                .foregroundStyle(Color.suave)
                .padding(.vertical, 8)
            Divider()
            ForEach(produtos.prefix(6)) { opcao in
                let saldo = opcao.tamanhos.reduce(0) { $0 + $1.disponivel }
                Button {
                    produto = opcao
                    tamanho = opcao.tamanhos.count == 1 ? opcao.tamanhos.first : nil
                    produtos = []
                } label: {
                    colunas(
                        Text(opcao.referencia).font(.subheadline.weight(.medium)),
                        VStack(alignment: .leading, spacing: 2) {
                            Text(opcao.nome).font(.subheadline)
                            Text(opcao.tamanhos.map(\.tamanho).joined(separator: " · ")).font(.caption).foregroundStyle(Color.suave)
                        },
                        Text(opcao.tamanhos.first.map { Dinheiro.formatar(carrinho.preco($0)) } ?? "").font(.subheadline.weight(.semibold)),
                        Text(saldo > 0 ? "\(saldo) pç" : "sem saldo").font(.caption).foregroundStyle(saldo > 0 ? Color.suave : .red)
                    )
                    .foregroundStyle(Color.texto)
                    .padding(.vertical, 8)
                    .contentShape(.rect)
                }
                .buttonStyle(.plain)
                Divider()
            }
        }
        .background(Color.cartao, in: .rect(cornerRadius: 12))
        .overlay(RoundedRectangle(cornerRadius: 12).stroke(Color.bordaCampo))
        .shadow(color: .black.opacity(0.08), radius: 8, y: 3)
    }

    private func colunas(_ referencia: some View, _ descricao: some View, _ preco: some View, _ estoque: some View) -> some View {
        HStack(spacing: 10) {
            referencia.frame(width: 64, alignment: .leading)
            descricao.frame(maxWidth: .infinity, alignment: .leading)
            preco.frame(width: 90, alignment: .trailing)
            estoque.frame(width: 64, alignment: .trailing)
        }
        .lineLimit(1)
        .padding(.horizontal, 12)
    }

    private func adicionar() {
        guard let produto, let tamanho else { return }
        for _ in 0..<min(max(Int(quantidade) ?? 1, 1), 999) { carrinho.adicionar(produto, tamanho) }
        limpar()
    }

    private func limpar() {
        produto = nil
        tamanho = nil
        busca = ""
        quantidade = "1"
    }
}

extension View {
    /// Campo preenchido em cinza, como no desktop.
    func campoDoDesktop() -> some View {
        foregroundStyle(Color.texto)
            .padding(.horizontal, 12)
            .frame(maxWidth: .infinity, minHeight: 48)
            .background(Color.campo, in: .rect(cornerRadius: 12))
            .overlay(RoundedRectangle(cornerRadius: 12).stroke(Color.bordaCampo))
    }
}
