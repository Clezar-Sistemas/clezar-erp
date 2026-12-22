import Nucleo
import SwiftUI

/// O Início do desktop: as consultas numa pílula, os botões de criar na cor de cada módulo e o calendário.
struct InicioView: View {
    let consultar: (TipoDePedido) -> Void

    @Environment(\.telaAmpla) private var ampla
    @Environment(\.criarPedido) private var criar

    var body: some View {
        PilhaDaAba {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    if ampla {
                        ViewThatFits(in: .horizontal) {
                            HStack { consultas.fixedSize(); Spacer(); botoes.fixedSize() }
                            VStack(alignment: .leading, spacing: 12) { consultas.fixedSize(); botoes.fixedSize() }
                        }
                    } else {
                        // No iPhone as listas já estão na aba Pedidos da barra de baixo.
                        botoes
                    }
                    CalendarioView(verTodas: { consultar(.encomendas) })
                }
                .padding(16)
            }
            // O que rola para cima some antes do relógio, sem faixa cortando o degradê.
            .clipped()
            .background(FundoDoModulo(modulo: .inicio))
            .navigationTitle("Início")
            .navigationBarTitleDisplayMode(.inline)
        }
    }

    private var consultas: some View {
        HStack(spacing: 4) {
            ForEach(TipoDePedido.allCases) { tipo in
                Button {
                    consultar(tipo)
                } label: {
                    HStack(spacing: 6) {
                        Icone(tipo.icone, tamanho: 16).foregroundStyle(tipo.modulo.tinta)
                        Text(tipo.rawValue).font(.subheadline.weight(.medium)).foregroundStyle(Color.texto)
                            .lineLimit(1).minimumScaleFactor(0.8)
                    }
                    .padding(.horizontal, ampla ? 16 : 4)
                    .frame(maxWidth: ampla ? nil : .infinity, minHeight: 44)
                    .contentShape(.capsule)
                }
                .buttonStyle(Afundar())
            }
        }
        .padding(5)
        .background(Color.cartao, in: .capsule)
        .shadow(color: .black.opacity(0.08), radius: 6, y: 2)
    }

    private var botoes: some View {
        HStack(spacing: 10) {
            ForEach([TipoDePedido.fichas, .encomendas, .vendas]) { tipo in
                Button {
                    criar(tipo)
                } label: {
                    conteudoDoBotao(tipo)
                        .foregroundStyle(.white)
                        .background(tipo.modulo.cor, in: .rect(cornerRadius: ampla ? 30 : 18))
                        .shadow(color: .black.opacity(0.12), radius: 5, y: 2)
                }
                .buttonStyle(Afundar())
            }
        }
    }

    @ViewBuilder
    private func conteudoDoBotao(_ tipo: TipoDePedido) -> some View {
        if ampla {
            HStack(spacing: 8) {
                Icone(tipo.icone, tamanho: 17)
                Text(tipo.novo).font(.subheadline.weight(.semibold))
            }
            .padding(.horizontal, 22)
            .frame(minHeight: 50)
        } else {
            VStack(spacing: 6) {
                Icone(tipo.icone, tamanho: 22)
                Text(tipo.novo).font(.caption.weight(.semibold)).lineLimit(1).minimumScaleFactor(0.8)
            }
            .frame(maxWidth: .infinity, minHeight: 68)
        }
    }
}

/// Toque com resposta: o botão encolhe um pouco.
struct Afundar: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 0.96 : 1)
            .animation(.easeOut(duration: 0.12), value: configuration.isPressed)
    }
}
