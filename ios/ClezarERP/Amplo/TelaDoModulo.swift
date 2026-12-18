import SwiftUI

/// A tela do módulo do desktop: Registros à esquerda, Operações em blocos no meio e Cadastros à direita.
struct TelaDoModulo: View {
    let modulo: ModuloDaBarra
    let criar: (TipoDePedido) -> Void

    private var registro: (String, String, Destino)? {
        switch modulo {
        case .vendas: ("Vendas", "icone-nota", .pedidos(.vendas))
        case .encomendas: ("Encomendas", "icone-nota", .pedidos(.encomendas))
        case .fichas: ("Fichas", "icone-nota", .pedidos(.fichas))
        case .financeiro: ("A receber e pagar", "icone-financeiro", .contas)
        case .estoque, .inicio: nil
        }
    }

    private var cadastro: (String, String, Destino)? {
        switch modulo {
        case .vendas, .encomendas: ("Clientes", "icone-cadastros", .clientes)
        case .fichas: ("Revendedores", "icone-cadastros", .revendedores)
        case .estoque: ("Produtos", "icone-produto", .produtos)
        case .financeiro, .inicio: nil
        }
    }

    private var operacao: TipoDePedido? {
        switch modulo {
        case .vendas: .vendas
        case .encomendas: .encomendas
        case .fichas: .fichas
        case .estoque, .financeiro, .inicio: nil
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 20) {
            HStack(spacing: 14) {
                Icone(modulo.icone, tamanho: 22)
                    .foregroundStyle(.white)
                    .frame(width: 46, height: 46)
                    .background(modulo.cores.cor, in: .rect(cornerRadius: 12))
                Text(modulo.rotulo).font(.title3.weight(.bold)).foregroundStyle(Color.texto)
            }
            HStack(alignment: .top, spacing: 16) {
                coluna("Registros e consultas") { if let registro { atalho(registro) } }
                    .padding(.top, 16)
                operacoes
                coluna("Cadastros") { if let cadastro { atalho(cadastro) } }
                    .padding(.top, 16)
            }
        }
        .padding(16)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .background(FundoDoModulo(modulo: modulo.cores))
        .toolbarVisibility(.hidden, for: .navigationBar)
    }

    private func titulo(_ texto: String) -> some View {
        Text(texto.uppercased())
            .font(.footnote.weight(.bold))
            .tracking(0.6)
            .foregroundStyle(modulo.cores.tinta)
    }

    private func coluna(_ nome: String, @ViewBuilder _ conteudo: () -> some View) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            titulo(nome)
            conteudo()
        }
        .padding(.horizontal, 8)
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private var operacoes: some View {
        VStack(alignment: .leading, spacing: 14) {
            titulo("Operações")
            if let tipo = operacao {
                Button { criar(tipo) } label: {
                    VStack(spacing: 12) {
                        Icone("icone-mais", tamanho: 20)
                            .frame(width: 40, height: 40)
                            .background(.white.opacity(0.18), in: .rect(cornerRadius: 10))
                        Text(tipo.novo).font(.subheadline.weight(.semibold))
                    }
                    .foregroundStyle(.white)
                    .frame(maxWidth: .infinity, minHeight: 130)
                    .background(modulo.cores.cor, in: .rect(cornerRadius: 22))
                    .shadow(color: .black.opacity(0.12), radius: 6, y: 3)
                }
                .buttonStyle(Afundar())
            }
        }
        .padding(16)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .background(Color.cartao.opacity(0.55), in: .rect(cornerRadius: 24))
        .overlay(RoundedRectangle(cornerRadius: 24).stroke(Color.bordaCampo))
    }

    private func atalho(_ item: (String, String, Destino)) -> some View {
        NavigationLink(value: item.2) {
            HStack(spacing: 14) {
                Icone(item.1, tamanho: 18)
                    .foregroundStyle(modulo.cores.tinta)
                    .frame(width: 36, height: 36)
                    .background(Color.cartao, in: .rect(cornerRadius: 10))
                Text(item.0).font(.subheadline).foregroundStyle(Color.texto).multilineTextAlignment(.leading)
            }
            .frame(minHeight: 44)
        }
        .buttonStyle(Afundar())
    }
}

/// A luz da cor do módulo no canto, como o cenário do desktop.
struct FundoDoModulo: View {
    let modulo: Modulo

    var body: some View {
        ZStack {
            Color.fundo
            RadialGradient(colors: [modulo.cor.opacity(0.10), .clear], center: .topLeading, startRadius: 0, endRadius: 620)
        }
        .ignoresSafeArea()
    }
}
