import Nucleo
import SwiftUI

/// A situação em pílula, com o ponto na cor, como nas listagens do desktop.
struct Selo: View {
    let texto: String
    let tom: Color

    var body: some View {
        HStack(spacing: 5) {
            Circle().fill(tom).frame(width: 6, height: 6)
            Text(texto).font(.caption.weight(.semibold)).lineLimit(1)
        }
        .foregroundStyle(tom)
        .padding(.horizontal, 9)
        .padding(.vertical, 4)
        .background(tom.opacity(0.13), in: .capsule)
    }
}

/// A bolinha com a inicial, como na listagem de clientes do desktop.
struct Inicial: View {
    let nome: String
    var tamanho: CGFloat = 40

    private var cor: Color {
        let cores: [Modulo] = [.fichas, .estoque, .financeiro, .encomendas, .cadastros]
        return cores[nome.unicodeScalars.reduce(0) { $0 + Int($1.value) } % cores.count].cor
    }

    var body: some View {
        Text(String(nome.prefix(1)).uppercased())
            .font(.system(size: tamanho * 0.4, weight: .bold))
            .foregroundStyle(.white)
            .frame(width: tamanho, height: tamanho)
            .background(cor, in: .circle)
            .accessibilityHidden(true)
    }
}

/// O título da tela de um módulo: o ícone num quadrado na cor dele e o nome.
struct TituloDoModulo: View {
    let modulo: Modulo
    let icone: String
    let texto: String

    var body: some View {
        HStack(spacing: 12) {
            Icone(icone, tamanho: 22)
                .foregroundStyle(.white)
                .frame(width: 44, height: 44)
                .background(modulo.cor, in: .rect(cornerRadius: 12))
            Text(texto).font(.title3.weight(.bold)).foregroundStyle(Color.texto)
            Spacer(minLength: 0)
        }
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isHeader)
    }
}

/// A logo da empresa, sempre redonda; sem logo (ou enquanto ela carrega), a inicial do nome.
struct LogoDaEmpresa: View {
    let empresa: Empresa?
    var tamanho: CGFloat = 32

    var body: some View {
        let nome = empresa?.nome ?? ""
        if let texto = empresa?.logoUrl, let url = URL(string: texto) {
            AsyncImage(url: url) { fase in
                if let imagem = fase.image {
                    imagem.resizable().scaledToFill()
                } else {
                    Inicial(nome: nome, tamanho: tamanho)
                }
            }
            .frame(width: tamanho, height: tamanho)
            .clipShape(.circle)
            .accessibilityHidden(true)
        } else {
            Inicial(nome: nome, tamanho: tamanho).accessibilityHidden(true)
        }
    }
}
