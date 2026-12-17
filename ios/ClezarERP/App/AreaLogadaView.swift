import Nucleo
import SwiftUI

enum Aba: Hashable { case inicio, pedidos, produtos, mais }

enum TipoDePedido: String, CaseIterable, Identifiable {
    case encomendas = "Encomendas"
    case vendas = "Vendas"
    case fichas = "Fichas"

    var id: Self { self }

    var modulo: Modulo {
        switch self {
        case .encomendas: .encomendas
        case .vendas: .vendas
        case .fichas: .fichas
        }
    }

    /// Título do botão de criar.
    var novo: String {
        switch self {
        case .encomendas: "Nova encomenda"
        case .vendas: "Nova venda"
        case .fichas: "Nova ficha"
        }
    }

    var icone: String {
        switch self {
        case .encomendas: "icone-encomendas"
        case .vendas: "icone-vendas"
        case .fichas: "icone-fichas"
        }
    }

    var cancelar: String {
        switch self {
        case .encomendas: "Cancelar encomenda"
        case .vendas: "Cancelar venda"
        case .fichas: "Cancelar ficha"
        }
    }

    var caminho: String {
        switch self {
        case .encomendas: "encomendas"
        case .vendas: "vendas"
        case .fichas: "fichas"
        }
    }
}

private struct Lancado {
    let tipo: TipoDePedido
    let id: UUID
    let referencia: String
}

/// O app depois de entrar: a tela da aba e a barra embaixo, com o "+" no meio.
struct AreaLogadaView: View {
    let sessao: SessaoAutenticada
    let empresa: Empresa

    @State private var agenda: AgendaDeEntregas

    init(sessao: SessaoAutenticada, empresa: Empresa, repositorio: Repositorio) {
        self.repositorio = repositorio
        self.sessao = sessao
        self.empresa = empresa
        // Fica aqui para o mês escolhido não se perder ao trocar de aba.
        _agenda = State(initialValue: AgendaDeEntregas(repositorio: repositorio))
    }

    @Environment(ModeloDaSessao.self) private var modelo
    @State private var aba = Aba.inicio
    @State private var modulo = ModuloDaBarra.inicio
    @Environment(\.horizontalSizeClass) private var largura
    @State private var tipo = TipoDePedido.encomendas
    @State private var criando = false
    @State private var formulario: TipoDePedido?
    /// Muda a cada gravação para as telas buscarem de novo.
    @State private var revisao = 0
    @State private var toques: [Aba: Int] = [:]
    @State private var desfazer = Desfazer()
    @State private var aDesfazer: Lancado?
    @Environment(\.accessibilityReduceMotion) private var semMovimento
    private let repositorio: Repositorio

    var body: some View {
        Group {
            if ampla {
                AreaAmplaView(empresa: empresa, modulo: $modulo, formulario: $formulario) { lancamento($0) }
                    .safeAreaInset(edge: .bottom, spacing: 0) { BarraDeDesfazer(desfazer: desfazer) }
            } else {
                estreita
            }
        }
        // No iPad o lançamento abre no meio da tela, com o menu à vista.
        .fullScreenCover(item: Binding(get: { ampla ? nil : formulario }, set: { formulario = $0 })) { lancamento($0) }
        .confirmationDialog("Desfazer o lançamento?", isPresented: Binding(get: { aDesfazer != nil }, set: { if !$0 { aDesfazer = nil } }),
                            titleVisibility: .visible, presenting: aDesfazer) { item in
            Button(item.tipo.cancelar, role: .destructive) { Task { await cancelar(item) } }
            Button("Manter", role: .cancel) {}
        } message: { item in
            Text("\(item.referencia) fica no histórico como cancelada.")
        }
        .environment(agenda)
        .environment(\.repositorio, repositorio)
        .environment(\.revisao, revisao)
        .environment(\.telaAmpla, ampla)
        .environment(\.criarPedido) { formulario = $0 }
    }

    private func lancamento(_ escolhido: TipoDePedido) -> some View {
        Group {
            switch escolhido {
            case .vendas: NovaVendaView { gravada(.vendas, $0) }
            case .fichas: NovaFichaView { gravada(.fichas, $0) }
            case .encomendas: NovaEncomendaView { gravada(.encomendas, $0) }
            }
        }
        .environment(\.fecharLancamento) { formulario = nil }
        .environment(\.repositorio, repositorio)
        .environment(\.telaAmpla, ampla)
        .environment(modelo)
    }

    private var ampla: Bool { UIDevice.current.userInterfaceIdiom == .pad && largura == .regular }

    /// iPhone (e iPad estreito): abas embaixo e o "+" no meio.
    private var estreita: some View {
        TabView(selection: $aba) {
            tela(.inicio) {
                InicioView { escolhido in
                    tipo = escolhido
                    aba = .pedidos
                }
            }
            tela(.pedidos) { PedidosView(tipo: $tipo) }
            tela(.produtos) { ProdutosView() }
            tela(.mais) { MaisView(sessao: sessao, empresa: empresa) }
        }
        .overlay { menuDeCriar }
        .animation(semMovimento ? .easeOut(duration: 0.15) : .spring(duration: 0.3, bounce: 0.2), value: criando)
        .safeAreaInset(edge: .bottom, spacing: 0) {
            VStack(spacing: 0) {
                BarraDeDesfazer(desfazer: desfazer)
                BarraInferior(aba: $aba, criando: $criando) { toques[aba, default: 0] += 1 }
            }
        }
    }

    private func tela(_ destino: Aba, @ViewBuilder _ conteudo: () -> some View) -> some View {
        conteudo()
            .environment(\.voltarAoTopo, toques[destino, default: 0])
            .toolbarVisibility(.hidden, for: .tabBar)
            .tag(destino)
    }

    private func gravada(_ tipo: TipoDePedido, _ registro: RegistroGravado) {
        let referencia = registro.referencia ?? ""
        revisao += 1
        desfazer.oferecer("\(referencia) registrada.") {
            aDesfazer = Lancado(tipo: tipo, id: registro.id, referencia: referencia)
        }
    }

    private func cancelar(_ item: Lancado) async {
        await modelo.executar {
            try await repositorio.cancelar(item.tipo, id: item.id, motivo: "Desfeito logo após o lançamento")
            modelo.aviso = "\(item.referencia) cancelada."
            revisao += 1
        }
    }

    private var menuDeCriar: some View {
        ZStack(alignment: .bottom) {
            if criando {
                Color.black.opacity(0.65)
                    .ignoresSafeArea()
                    .onTapGesture { criando = false }
                    .accessibilityLabel("Fechar")
                    .accessibilityAddTraits(.isButton)
                    .transition(.opacity)
                VStack(spacing: 8) {
                    opcao(.vendas)
                    opcao(.fichas)
                    opcao(.encomendas)
                }
                .frame(maxWidth: 420)
                .padding(16)
                .transition(semMovimento ? .opacity : .move(edge: .bottom).combined(with: .opacity))
            }
        }
    }

    private func opcao(_ opcao: TipoDePedido) -> some View {
        Button {
            criando = false
            formulario = opcao
        } label: {
            Label { Text(opcao.novo) } icon: { Icone(opcao.icone) }
                .font(.headline)
                .foregroundStyle(.white)
                .frame(maxWidth: .infinity, minHeight: 54)
                .background(opcao.modulo.cor, in: .rect(cornerRadius: 14))
        }
        .buttonStyle(.plain)
    }
}
