import Nucleo
import SwiftUI

/// Encomendas, vendas e fichas numa tela só.
struct PedidosView: View {
    @Binding var tipo: TipoDePedido

    var body: some View {
        PilhaDaAba { ListaDePedidos(tipo: $tipo, comEscolha: true) }
            .tint(tipo.modulo.tinta)
    }
}

/// A lista de um tipo de pedido, como a do desktop: totais no alto, busca, situações e os registros.
/// No iPhone tem o seletor dos três; no iPad cada módulo mostra o seu.
struct ListaDePedidos: View {
    @Binding var tipo: TipoDePedido
    let comEscolha: Bool

    @Environment(\.telaAmpla) private var ampla
    @Environment(\.criarPedido) private var criar
    @Environment(\.dismiss) private var voltar
    @State private var busca = ""
    @State private var marcadas: [TipoDePedido: Set<String>] = [:]
    @State private var recarga = 0

    private var situacoes: Binding<Set<String>> {
        Binding(get: { marcadas[tipo] ?? tipo.situacoesIniciais }, set: { marcadas[tipo] = $0 })
    }

    private var filtros: [String] {
        let escolhidas = situacoes.wrappedValue
        if escolhidas.isEmpty { return [] }
        return ["status:\(tipo.situacoes.map(\.valor).filter(escolhidas.contains).joined(separator: ","))"]
    }

    var body: some View {
        Group {
            if ampla { tabela } else { lista.id(tipo) }
        }
        .background(FundoDoModulo(modulo: tipo.modulo))
        .navigationTitle(tipo.rawValue)
        .navigationBarTitleDisplayMode(.inline)
        .toolbarVisibility(ampla ? .hidden : .automatic, for: .navigationBar)
        .onChange(of: tipo) { busca = "" }
    }

    /// iPad: os totais em cima e um quadro com a barra de ações, o cabeçalho e as linhas.
    private var tabela: some View {
        VStack(alignment: .leading, spacing: 12) {
            FaixaDeTotais(tipo: tipo, busca: busca, filtros: filtros).padding(.horizontal, 24)
            VStack(spacing: 0) {
                HStack(spacing: 10) {
                    Button("Voltar", systemImage: "chevron.left") { voltar() }
                        .labelStyle(.iconOnly)
                        .foregroundStyle(Color.texto)
                        .frame(width: 40, height: 44)
                    Button { criar(tipo) } label: {
                        Icone("icone-mais", tamanho: 20)
                            .foregroundStyle(.white)
                            .frame(width: 44, height: 44)
                            .background(tipo.modulo.cor, in: .circle)
                    }
                    .accessibilityLabel(tipo.novo)
                    CampoDeBusca(dica: "Buscar", texto: $busca, fundo: .campo).frame(minWidth: 140, maxWidth: 230)
                    Button("Atualizar", systemImage: "arrow.triangle.2.circlepath") { recarga += 1 }
                        .labelStyle(.iconOnly)
                        .foregroundStyle(Color.texto)
                        .frame(width: 44, height: 44)
                    BarraDeSituacoes(situacoes: tipo.situacoes, marcadas: situacoes)
                }
                .padding(12)
                ColunasDoPedido {
                    Text("NÚMERO")
                    Text(tipo == .encomendas ? "ENTREGA" : tipo == .fichas ? "ENVIO" : "DATA")
                    Text(tipo == .fichas ? "REVENDEDOR" : "CLIENTE")
                    Text(tipo == .fichas ? "PODER" : "PEÇAS")
                    Text(tipo == .fichas ? "VALOR" : "TOTAL")
                    Text("SITUAÇÃO")
                }
                .font(.caption.weight(.semibold))
                .foregroundStyle(Color.suave)
                .padding(.leading, 16)
                .padding(.trailing, 34)
                .padding(.vertical, 8)
                lista.id("\(tipo)|\(recarga)")
            }
            .background(Color.cartao, in: .rect(cornerRadius: 24))
            .clipShape(.rect(cornerRadius: 24))
            .shadow(color: .black.opacity(0.08), radius: 8, y: 2)
            .padding(.horizontal, 12)
            .padding(.bottom, 12)
        }
        .padding(.top, 8)
    }

    /// No iPhone tudo isto vai no alto da lista e rola com ela.
    private var cabecalho: some View {
        VStack(alignment: .leading, spacing: 12) {
            if comEscolha {
                TituloDoModulo(modulo: tipo.modulo, icone: tipo.icone, texto: tipo.rawValue)
                Picker("Tipo de pedido", selection: $tipo) {
                    ForEach(TipoDePedido.allCases) { Text($0.rawValue).tag($0) }
                }
                .pickerStyle(.segmented)
            }
            FaixaDeTotais(tipo: tipo, busca: busca, filtros: filtros)
            CampoDeBusca(dica: "Nome ou número", texto: $busca)
            BarraDeSituacoes(situacoes: tipo.situacoes, marcadas: situacoes)
        }
        .textCase(nil)
    }

    @ViewBuilder
    private var cabecalhoDoTelefone: some View {
        if !ampla { cabecalho }
    }

    @ViewBuilder
    private var lista: some View {
        switch tipo {
        case .encomendas:
            ListaPaginada(caminho: "api/encomendas", ordenar: "previsao:desc", vazio: "Nenhuma encomenda", busca: busca,
                          filtros: filtros, emQuadro: ampla, cabecalho: { cabecalhoDoTelefone }) { (e: EncomendaResumo) in
                NavigationLink(value: Destino.encomenda(e.id)) {
                    LinhaDePedido(numero: e.referencia, data: Datas.formatar(e.previsaoDeEntrega), pessoa: e.cliente,
                                  pecas: e.pedidas, total: Dinheiro.formatar(e.total), selo: e.situacao?.rotulo ?? e.status,
                                  tom: e.situacao?.cor ?? .suave)
                }
            }
        case .vendas:
            ListaPaginada(caminho: "api/vendas", vazio: "Nenhuma venda", busca: busca, filtros: filtros,
                          emQuadro: ampla, cabecalho: { cabecalhoDoTelefone }) { (v: VendaResumo) in
                NavigationLink(value: Destino.venda(v.id)) {
                    LinhaDePedido(numero: v.referencia, data: Datas.formatar(v.data), pessoa: v.pessoa, pecas: v.pecas,
                                  total: Dinheiro.formatar(v.total), selo: v.status,
                                  tom: v.status == "Cancelada" ? .red : Modulo.financeiro.tinta)
                }
            }
        case .fichas:
            ListaPaginada(caminho: "api/fichas", vazio: "Nenhuma ficha", busca: busca, filtros: filtros,
                          emQuadro: ampla, cabecalho: { cabecalhoDoTelefone }) { (f: FichaResumo) in
                NavigationLink(value: Destino.ficha(f.id)) {
                    LinhaDePedido(numero: f.referencia, data: Datas.formatar(f.dataDeEnvio), pessoa: f.revendedor,
                                  pecas: f.emPoder, total: Dinheiro.formatar(f.valorEmPoder),
                                  selo: f.atrasada ? "Atrasada" : f.status, tom: f.atrasada ? .red : .suave)
                }
            }
        }
    }
}
