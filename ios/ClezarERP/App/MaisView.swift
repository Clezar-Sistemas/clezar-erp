import SwiftUI

struct MaisView: View {
    @AppStorage(Aparencia.chave) private var aparencia = Aparencia.automatica

    var body: some View {
        PilhaDaAba(comTopo: true) {
            List {
                Section {
                    TituloDoModulo(modulo: .cadastros, icone: "icone-cadastros", texto: "Mais")
                        .listRowBackground(Color.clear)
                        .listRowInsets(EdgeInsets())
                }
                Section {
                    atalho(.clientes, "Clientes", icone: "icone-cadastros", modulo: .cadastros)
                    atalho(.revendedores, "Revendedores", icone: "icone-usuario", modulo: .fichas)
                    atalho(.contas, "A receber e pagar", icone: "icone-financeiro", modulo: .financeiro)
                    atalho(.whatsapp, "WhatsApp", icone: "icone-whatsapp", modulo: .whatsapp)
                    atalho(.producao, "Produção", icone: "icone-encomendas", modulo: .encomendas)
                    atalho(.ajustarEstoque, "Ajustar estoque", icone: "icone-estoque", modulo: .estoque)
                }
                .listRowBackground(Color.cartao)
                Section("Aparência") {
                    Picker("Aparência", selection: $aparencia) {
                        ForEach(Aparencia.allCases, id: \.self) { Text($0.nome).tag($0) }
                    }
                    .pickerStyle(.segmented)
                }
                .listRowBackground(Color.cartao)
            }
            .scrollContentBackground(.hidden)
            // O que rola para cima some antes do relógio, sem faixa cortando o degradê.
            .clipped()
            .background(FundoDoModulo(modulo: .cadastros))
            .navigationTitle("Mais")
            .navigationBarTitleDisplayMode(.inline)
        }
    }

    private func atalho(_ destino: Destino, _ nome: String, icone: String, modulo: Modulo) -> some View {
        NavigationLink(value: destino) {
            HStack(spacing: 14) {
                Icone(icone, tamanho: 18)
                    .foregroundStyle(modulo.tinta)
                    .frame(width: 36, height: 36)
                    .background(modulo.cor.opacity(0.12), in: .rect(cornerRadius: 10))
                Text(nome).foregroundStyle(Color.texto)
            }
            .frame(minHeight: 40)
        }
    }
}
