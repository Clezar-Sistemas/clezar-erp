import Nucleo
import SwiftUI

/// O Início: no iPhone, a empresa e o usuário sobre o calendário (criar é pelo "+" do menu);
/// no iPad, as consultas numa pílula e os botões de criar, como no desktop.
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
                        HStack {
                            EmpresaDoTopo(comNome: false)
                            Spacer()
                            MenuDoUsuario(comNome: false)
                        }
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
                    .padding(.horizontal, 16)
                    .frame(minHeight: 44)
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
                    HStack(spacing: 8) {
                        Icone(tipo.icone, tamanho: 17)
                        Text(tipo.novo).font(.subheadline.weight(.semibold))
                    }
                    .padding(.horizontal, 22)
                    .frame(minHeight: 50)
                    .foregroundStyle(.white)
                    .background(tipo.modulo.cor, in: .rect(cornerRadius: 30))
                        .shadow(color: .black.opacity(0.12), radius: 5, y: 2)
                }
                .buttonStyle(Afundar())
            }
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
