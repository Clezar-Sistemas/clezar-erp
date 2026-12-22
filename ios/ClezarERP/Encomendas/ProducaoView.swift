import Nucleo
import SwiftUI

/// O que falta fabricar, da entrega mais próxima para a mais distante: diz-se o que ficou pronto e salva-se de uma vez.
struct ProducaoView: View {
    @Environment(\.repositorio) private var repositorio
    @Environment(ModeloDaSessao.self) private var modelo
    @State private var encomendas: [Pendente] = []
    @State private var prontas: [UUID: Int] = [:]
    @State private var carregando = true
    @State private var salvando = false

    private struct Pendente: Identifiable {
        let id: UUID
        let resumo: EncomendaResumo
        let itens: [EncomendaDetalhe.Item]
    }

    private var total: Int { prontas.values.reduce(0, +) }

    var body: some View {
        List {
            ForEach(encomendas) { encomenda in
                Section("\(encomenda.resumo.referencia) · \(encomenda.resumo.cliente) · \(Datas.formatar(encomenda.resumo.previsaoDeEntrega))") {
                    ForEach(encomenda.itens) { linha($0) }
                    Button("Tudo pronto") {
                        for item in encomenda.itens { prontas[item.id] = item.solicitada - item.fabricada }
                    }
                }
            }
        }
        .overlay {
            if carregando && encomendas.isEmpty { ProgressView() }
            else if encomendas.isEmpty { ContentUnavailableView("Nada por fabricar", systemImage: "checkmark.circle") }
        }
        .scrollContentBackground(.hidden)
        .background(Color.fundo.ignoresSafeArea())
        .navigationTitle("Produção")
        .safeAreaInset(edge: .bottom, spacing: 0) {
            if total > 0 {
                Button { Task { await salvar() } } label: {
                    Group {
                        if salvando { ProgressView().tint(.white) }
                        else { Label(total == 1 ? "Salvar 1 peça pronta" : "Salvar \(total) peças prontas", systemImage: "checkmark").font(.headline) }
                    }
                    .foregroundStyle(.white)
                    .frame(maxWidth: .infinity, minHeight: 52)
                    .background(Modulo.encomendas.cor, in: .capsule)
                }
                .buttonStyle(.plain)
                .disabled(salvando)
                .padding(16)
                .background(Color.cartao)
            }
        }
        .task { await carregar() }
        .refreshable { await carregar() }
    }

    private func linha(_ item: EncomendaDetalhe.Item) -> some View {
        let falta = item.solicitada - item.fabricada
        return Stepper(value: Binding(get: { prontas[item.id] ?? 0 }, set: { prontas[item.id] = $0 }), in: 0...falta) {
            VStack(alignment: .leading) {
                Text("\(item.produto) · \(item.tamanho)")
                Text("\(prontas[item.id] ?? 0) de \(falta) por fazer").font(.caption).foregroundStyle(Color.suave)
            }
        }
    }

    private func carregar() async {
        carregando = true
        defer { carregando = false }
        await modelo.executar {
            // O filtro aceita um status por vez.
            var resumos: [EncomendaResumo] = []
            for status in ["Aberta", "EmProducao"] {
                let pagina: Pagina<EncomendaResumo> = try await repositorio.pagina("api/encomendas", tamanho: 100, ordenar: "previsao:asc",
                                                                                     filtros: ["status:\(status)"])
                resumos += pagina.itens
            }
            var achadas: [Pendente] = []
            for resumo in resumos.sorted(by: { $0.previsaoDeEntrega < $1.previsaoDeEntrega }) {
                let detalhe: EncomendaDetalhe = try await repositorio.obter("api/encomendas/\(resumo.id)")
                let itens = detalhe.itens.filter { $0.doEstoque != true && $0.solicitada > $0.fabricada }
                if !itens.isEmpty { achadas.append(Pendente(id: resumo.id, resumo: resumo, itens: itens)) }
            }
            encomendas = achadas
            prontas = [:]
        }
    }

    private func salvar() async {
        salvando = true
        defer { salvando = false }
        let deuCerto = await modelo.executar {
            for encomenda in encomendas {
                let itens = encomenda.itens.compactMap { item in
                    prontas[item.id].flatMap { $0 > 0 ? Producao.Item(itemDeEncomendaId: item.id, quantidade: $0) : nil }
                }
                if itens.isEmpty { continue }
                let _: RegistroGravado = try await repositorio.enviar("api/encomendas/\(encomenda.id)/producao", Producao(itens: itens))
                for item in encomenda.itens { prontas[item.id] = nil }
            }
        }
        if deuCerto { modelo.aviso = "Produção registrada." }
        await carregar()
    }
}
