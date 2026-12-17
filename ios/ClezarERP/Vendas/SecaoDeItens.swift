import Nucleo
import SwiftUI

struct SecaoDeItens: View {
    let passo: Int
    @Binding var carrinho: Carrinho
    let desfazer: Desfazer
    /// Encomenda: cada peça diz se sai do estoque ou vai para a produção.
    var escolheOrigem = false
    @State private var escolhendo = false
    @Environment(\.telaAmpla) private var ampla

    var body: some View {
        if ampla { itensDoDesktop } else { secao }
    }

    /// No iPad, como no desktop: a linha de lançar em cima e o carrinho embaixo.
    private var itensDoDesktop: some View {
        VStack(spacing: 16) {
            LancarItem(carrinho: $carrinho)
            if carrinho.vazio {
                Text("O carrinho está vazio. Busque um produto acima.")
                    .font(.subheadline)
                    .foregroundStyle(Color.suave)
                    .multilineTextAlignment(.center)
                    .padding(16)
                    .frame(maxWidth: .infinity, minHeight: 96)
                    .overlay(RoundedRectangle(cornerRadius: 16).stroke(Color.bordaCampo, style: StrokeStyle(lineWidth: 1, dash: [5])))
            }
            ForEach(carrinho.linhas) { linha in
                ViewThatFits(in: .horizontal) {
                    emLinha(linha)
                    cartao(linha)
                }
                .background(Color.cartao, in: .rect(cornerRadius: 12))
            }
        }
        .foregroundStyle(Color.texto)
        .animation(.easeOut(duration: 0.2), value: carrinho.linhas.count)
    }

    private var secao: some View {
        Secao(passo: passo, titulo: "Peças", icone: "icone-produto", pronto: !carrinho.vazio) {
            ForEach(carrinho.linhas) { linha in
                cartao(linha).transition(.opacity)
            }
            Button { escolhendo = true } label: {
                Label { Text("Adicionar produto") } icon: { Icone("icone-mais", tamanho: 18) }
                    .font(.body.weight(.semibold))
                    .frame(maxWidth: .infinity, minHeight: 50)
                    .overlay(RoundedRectangle(cornerRadius: 12).stroke(style: StrokeStyle(lineWidth: 1.5, dash: [6])))
                    .contentShape(.rect)
            }
            .buttonStyle(.plain)
            .foregroundStyle(.tint)
        }
        .animation(.easeOut(duration: 0.2), value: carrinho.linhas.count)
        .sheet(isPresented: $escolhendo) { SeletorDeProdutos(carrinho: $carrinho) }
    }

    /// O item do carrinho do desktop, tudo numa linha.
    private func emLinha(_ linha: LinhaDoCarrinho) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .bottom, spacing: 12) {
                Text(linha.nome).font(.body.weight(.medium))
                    .frame(minWidth: 100, idealWidth: 100, maxWidth: .infinity, minHeight: 40, alignment: .leading)
                coluna("Referência") { pilula(linha.referencia, fundo: Color.campo, tinta: Color.texto) }
                coluna("Tamanho") { pilula(linha.tamanho, fundo: Color.campo, tinta: Color.texto) }
                coluna("Quantidade") { quantidade(linha) }
                coluna("Preço") {
                    CampoDeValor(titulo: "", centavos: Binding(
                        get: { linha.preco }, set: { carrinho.alterar(linha.id, preco: $0) }))
                        .frame(width: 110)
                }
                coluna("Total") {
                    Text(Dinheiro.formatar(centavos: linha.total)).font(.body.weight(.semibold))
                        .frame(minWidth: 90, minHeight: 40, alignment: .trailing)
                }
                Button { remover(linha) } label: {
                    Icone("icone-fechar", tamanho: 16).frame(width: 36, height: 40).contentShape(.rect)
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Remover \(linha.nome) \(linha.tamanho)")
            }
            complemento(linha)
        }
        .padding(12)
        .overlay(RoundedRectangle(cornerRadius: 12).stroke(Color.bordaCampo))
    }

    private func coluna(_ rotulo: String, @ViewBuilder _ conteudo: () -> some View) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(rotulo).font(.caption).foregroundStyle(Color.suave)
            conteudo()
        }
        .fixedSize(horizontal: true, vertical: false)
    }

    private func pilula(_ texto: String, fundo: Color, tinta: Color) -> some View {
        Text(texto).font(.subheadline).foregroundStyle(tinta).lineLimit(1)
            .padding(.horizontal, 12)
            .frame(minHeight: 40)
            .background(fundo, in: .capsule)
    }

    /// Origem da peça (encomenda) e o aviso de estoque, nos dois desenhos.
    @ViewBuilder
    private func complemento(_ linha: LinhaDoCarrinho) -> some View {
        if escolheOrigem {
            HStack {
                Text("Sai de").font(.subheadline)
                Picker("Sai de", selection: Binding(get: { linha.doEstoque }, set: { carrinho.alterar(linha.id, doEstoque: $0) })) {
                    Text("Estoque").tag(true)
                    Text("Produção").tag(false)
                }
                .pickerStyle(.segmented)
                .frame(maxWidth: 320)
            }
        }
        if linha.doEstoque && linha.quantidade > linha.disponivel {
            Label("Só há \(linha.disponivel) no estoque", systemImage: "exclamationmark.triangle")
                .font(.caption).foregroundStyle(.orange)
        }
    }

    private func cartao(_ linha: LinhaDoCarrinho) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 4) {
                    Text(linha.nome).font(.body.weight(.medium))
                    Text("\(linha.referencia) · Tamanho \(linha.tamanho)").font(.caption).foregroundStyle(Color.suave)
                }
                Spacer()
                Button { remover(linha) } label: {
                    Icone("icone-lixeira", tamanho: 20).foregroundStyle(.red).frame(width: 44, height: 44).contentShape(.rect)
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Remover \(linha.nome) \(linha.tamanho)")
            }
            HStack {
                quantidade(linha)
                Spacer()
                Text(Dinheiro.formatar(centavos: linha.total)).font(.body.weight(.semibold))
            }
            CampoDeValor(titulo: "Preço", centavos: Binding(
                get: { linha.preco }, set: { carrinho.alterar(linha.id, preco: $0) }))
                .font(.subheadline)
            complemento(linha)
        }
        .padding(12)
        .overlay(RoundedRectangle(cornerRadius: 12).stroke(Color.bordaCampo))
    }

    private func quantidade(_ linha: LinhaDoCarrinho) -> some View {
        HStack(spacing: 4) {
            passoDeQuantidade("minus", "Diminuir") { carrinho.alterar(linha.id, quantidade: linha.quantidade - 1) }
                .disabled(linha.quantidade <= 1)
                .opacity(linha.quantidade <= 1 ? 0.35 : 1)
            Text("\(linha.quantidade)").font(.title3.weight(.semibold)).frame(minWidth: 36)
            passoDeQuantidade("plus", "Aumentar") { carrinho.alterar(linha.id, quantidade: linha.quantidade + 1) }
        }
        .padding(4)
        .background(Color.fundo, in: .capsule)
        .sensoryFeedback(.selection, trigger: linha.quantidade)
    }

    private func passoDeQuantidade(_ icone: String, _ rotulo: String, acao: @escaping () -> Void) -> some View {
        Button(action: acao) {
            Image(systemName: icone).font(.headline).frame(width: 40, height: 40).contentShape(.circle)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(rotulo)
    }

    private func remover(_ linha: LinhaDoCarrinho) {
        guard let fora = carrinho.remover(linha.id) else { return }
        desfazer.oferecer("\(linha.nome) \(linha.tamanho) removido.") { carrinho.restaurar(fora.linha, na: fora.posicao) }
    }
}
