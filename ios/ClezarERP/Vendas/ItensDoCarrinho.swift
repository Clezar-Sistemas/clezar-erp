import Nucleo
import SwiftUI

/// As peças já escolhidas, uma linha cada: quantidade ao lado, e o preço abre com um toque no valor.
struct ItensDoCarrinho: View {
    @Binding var carrinho: Carrinho
    let desfazer: Desfazer
    /// Encomenda: cada peça diz se sai do estoque ou vai para a produção.
    var escolheOrigem = false
    @State private var editando: UUID?

    var body: some View {
        GrupoDeCampos {
            ForEach(carrinho.linhas) { linha in
                VStack(spacing: 8) {
                    topo(linha)
                    if editando == linha.id {
                        CampoDeValor(titulo: "Preço da peça", centavos: Binding(
                            get: { linha.preco }, set: { carrinho.alterar(linha.id, preco: $0) }))
                    }
                    if escolheOrigem {
                        Picker("Sai de", selection: Binding(get: { linha.doEstoque }, set: { carrinho.alterar(linha.id, doEstoque: $0) })) {
                            Text("Do estoque").tag(true)
                            Text("Para produção").tag(false)
                        }
                        .pickerStyle(.segmented)
                    }
                    if linha.doEstoque && linha.quantidade > linha.disponivel {
                        Label("Só há \(linha.disponivel) no estoque", systemImage: "exclamationmark.triangle")
                            .font(.caption).foregroundStyle(.orange)
                            .frame(maxWidth: .infinity, alignment: .leading)
                    }
                }
                .padding(.vertical, 8)
                .overlay(alignment: .bottom) {
                    if linha.id != carrinho.linhas.last?.id { Color.bordaCampo.frame(height: 0.5) }
                }
            }
            if carrinho.vazio {
                Text("Nenhuma peça. Volte para escolher.").font(.subheadline).foregroundStyle(Color.suave).frame(minHeight: 52)
            }
        }
    }

    private func topo(_ linha: LinhaDoCarrinho) -> some View {
        HStack(spacing: 6) {
            FotoDoProduto(endereco: linha.imagemUrl, lado: 40)
            VStack(alignment: .leading, spacing: 2) {
                Text(linha.nome).font(.subheadline.weight(.medium)).lineLimit(2)
                Text("Tamanho \(linha.tamanho)").font(.caption).foregroundStyle(Color.suave)
            }
            Spacer(minLength: 4)
            passo(linha.quantidade > 1 ? "minus" : "trash", linha.quantidade > 1 ? "Diminuir" : "Remover") {
                if linha.quantidade > 1 { carrinho.alterar(linha.id, quantidade: linha.quantidade - 1) } else { remover(linha) }
            }
            Text("\(linha.quantidade)").font(.body.weight(.semibold)).frame(minWidth: 22)
            passo("plus", "Aumentar") { carrinho.alterar(linha.id, quantidade: linha.quantidade + 1) }
            Button { withAnimation(.rapida) { editando = editando == linha.id ? nil : linha.id } } label: {
                Text(Dinheiro.formatar(centavos: linha.total))
                    .font(.subheadline.weight(.semibold))
                    .underline(pattern: .dot)
                    .frame(minWidth: 84, minHeight: 44, alignment: .trailing)
                    .contentShape(.rect)
            }
            .buttonStyle(.plain)
            .accessibilityHint("Muda o preço")
        }
        .sensoryFeedback(.selection, trigger: linha.quantidade)
    }

    private func passo(_ icone: String, _ rotulo: String, acao: @escaping () -> Void) -> some View {
        Button(action: acao) {
            Image(systemName: icone).font(.subheadline.weight(.semibold))
                .frame(width: 36, height: 36)
                .background(Color.fundo, in: .circle)
                .frame(height: 44)
                .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(rotulo)
    }

    private func remover(_ linha: LinhaDoCarrinho) {
        guard let fora = carrinho.remover(linha.id) else { return }
        desfazer.oferecer("\(linha.nome) \(linha.tamanho) removido.") { carrinho.restaurar(fora.linha, na: fora.posicao) }
    }
}
