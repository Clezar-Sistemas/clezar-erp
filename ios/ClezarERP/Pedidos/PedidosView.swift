import Nucleo
import SwiftUI

/// Encomendas, vendas e fichas numa tela só.
struct PedidosView: View {
    @Binding var tipo: TipoDePedido

    var body: some View {
        PilhaDaAba(aoTocarDeNovo: proximo) { ListaDePedidos(tipo: $tipo, comEscolha: true) }
            .tint(tipo.modulo.tinta)
    }

    /// Vendas, encomendas, fichas e de volta ao começo.
    private func proximo() {
        let todos = TipoDePedido.allCases
        withAnimation(.rapida) { tipo = todos[(tipo.posicao + 1) % todos.count] }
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
    @State private var periodo = Periodo.tudo
    /// Para que lado a lista nova entra: 1 da direita, -1 da esquerda.
    @State private var sentido: CGFloat = 1

    private var situacoes: Binding<Set<String>> {
        Binding(get: { marcadas[tipo] ?? tipo.situacoesIniciais }, set: { marcadas[tipo] = $0 })
    }

    private var filtros: [String] {
        let escolhidas = situacoes.wrappedValue
        let status = escolhidas.isEmpty ? [] : ["status:\(tipo.situacoes.map(\.valor).filter(escolhidas.contains).joined(separator: ","))"]
        return status + (tipo == .vendas ? periodo.filtros() : [])
    }

    var body: some View {
        Group {
            if ampla { tabela } else { telefone }
        }
        // O que rola para cima some antes do relógio, sem faixa cortando o degradê.
        .clipped()
        .background(FundoDoModulo(modulo: tipo.modulo))
        .navigationTitle(tipo.rawValue)
        .navigationBarTitleDisplayMode(.inline)
        .toolbarVisibility(ampla ? .hidden : .automatic, for: .navigationBar)
        .onChange(of: tipo) { busca = "" }
    }

    /// iPhone: o seletor fica preso no alto (para a troca animar) e a lista nova entra do lado escolhido.
    private var telefone: some View {
        VStack(spacing: 0) {
            if comEscolha {
                SeletorDePedido(tipo: $tipo)
                    .padding(.horizontal, 16)
                    .padding(.vertical, 8)
            }
            ZStack {
                lista
                    .contentMargins(.top, 0, for: .scrollContent)
                    .id(tipo)
                    .transition(.asymmetric(insertion: .offset(x: sentido * 24).combined(with: .opacity),
                                            removal: .opacity))
            }
        }
        .onChange(of: tipo) { antes, depois in sentido = depois.posicao > antes.posicao ? 1 : -1 }
        .sensoryFeedback(.selection, trigger: tipo)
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
            if tipo == .vendas {
                Abas(opcoes: Periodo.allCases.map { (valor: $0, nome: $0.nome) }, escolhida: $periodo)
            }
            FaixaDeTotais(tipo: tipo, busca: busca, filtros: filtros)
            CampoDeBusca(dica: "Nome ou número", texto: $busca)
            BarraDeSituacoes(situacoes: tipo.situacoes, marcadas: situacoes)
        }
        // O canto arredondado da lista cortava a primeira letra dos totais.
        .padding(.top, 10)
        .padding(.horizontal, 6)
        .textCase(nil)
    }

    @ViewBuilder
    private var cabecalhoDoTelefone: some View {
        if !ampla { cabecalho }
    }

    /// Só no iPhone, onde os três ficam na mesma tela; nas pontas não dá a volta.
    private var aoArrastar: ((Int) -> Void)? {
        guard comEscolha, !ampla else { return nil }
        return { lado in
            let todos = TipoDePedido.allCases
            let destino = tipo.posicao + lado
            if todos.indices.contains(destino) { withAnimation(.rapida) { tipo = todos[destino] } }
        }
    }

    @ViewBuilder
    private var lista: some View {
        switch tipo {
        case .encomendas:
            ListaPaginada(caminho: "api/encomendas", ordenar: "previsao:desc", vazio: "Nenhuma encomenda", busca: busca,
                          filtros: filtros, emQuadro: ampla, aoArrastar: aoArrastar, cabecalho: { cabecalhoDoTelefone }) { (e: EncomendaResumo) in
                NavigationLink(value: Destino.encomenda(e.id)) {
                    LinhaDePedido(numero: e.referencia, data: Datas.formatar(e.previsaoDeEntrega), pessoa: e.cliente,
                                  pecas: e.pedidas, total: Dinheiro.formatar(e.total), selo: e.situacao?.rotulo ?? e.status,
                                  tom: e.situacao?.cor ?? .suave)
                }
            }
        case .vendas:
            ListaPaginada(caminho: "api/vendas", vazio: "Nenhuma venda", busca: busca, filtros: filtros,
                          emQuadro: ampla, aoArrastar: aoArrastar, cabecalho: { cabecalhoDoTelefone }) { (v: VendaResumo) in
                NavigationLink(value: Destino.venda(v.id)) {
                    LinhaDePedido(numero: v.referencia, data: Datas.formatar(v.data), pessoa: v.pessoa, pecas: v.pecas,
                                  total: Dinheiro.formatar(v.total), selo: v.status,
                                  tom: v.status == "Cancelada" ? .red : Modulo.financeiro.tinta)
                }
            }
        case .fichas:
            ListaPaginada(caminho: "api/fichas", vazio: "Nenhuma ficha", busca: busca, filtros: filtros,
                          emQuadro: ampla, aoArrastar: aoArrastar, cabecalho: { cabecalhoDoTelefone }) { (f: FichaResumo) in
                NavigationLink(value: Destino.ficha(f.id)) {
                    LinhaDePedido(numero: f.referencia, data: Datas.formatar(f.dataDeEnvio), pessoa: f.revendedor,
                                  pecas: f.emPoder, total: Dinheiro.formatar(f.valorEmPoder),
                                  selo: f.atrasada ? "Atrasada" : f.status, tom: f.atrasada ? .red : .suave)
                }
            }
        }
    }
}
