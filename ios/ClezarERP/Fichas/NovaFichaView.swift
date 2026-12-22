import Nucleo
import SwiftUI

struct NovaFichaView: View {
    let gravada: (RegistroGravado) -> Void

    @Environment(\.fecharLancamento) private var fechar
    @Environment(\.telaAmpla) private var ampla
    @Environment(\.repositorio) private var repositorio
    @Environment(ModeloDaSessao.self) private var modelo
    @State private var revendedor: Pessoa?
    @State private var escolhendo = false
    @State private var prazo = Calendar.current.date(byAdding: .day, value: 30, to: .now) ?? .now
    @State private var carrinho = Carrinho(tipoDePreco: .atacado)
    @State private var observacao = ""
    @State private var passo = 0
    @State private var envio = Date.now
    @State private var desfazer = Desfazer()
    @State private var gravando = false
    @State private var chave = ChaveDeEnvio()

    var body: some View {
        Group {
            if ampla { formularioAmplo } else { fluxo }
        }
        .sheet(isPresented: $escolhendo) {
            SeletorDePessoa(titulo: "Revendedor", caminho: "api/fichas/revendedores") { revendedor = $0 }
        }
        .avisos(Bindable(modelo).aviso)
    }

    private var temDados: Bool { !carrinho.vazio || revendedor != nil }

    private var motivo: String? { Lancamento.motivoDaFicha(temRevendedor: revendedor != nil, carrinho) }

    private var formularioAmplo: some View {
        FormularioPadrao(titulo: "Nova ficha", modulo: .fichas, pecas: carrinho.pecas, total: carrinho.total,
                         acao: "Enviar ficha", motivo: motivo, gravando: gravando, temDados: temDados,
                         desfazer: desfazer, gravar: { Task { await gravar() } }) {
            Secao(titulo: "Revendedor", icone: "icone-usuario") {
                LinhaDeEscolha(texto: revendedor?.nome ?? "Escolher revendedor", detalhe: revendedor?.telefone) { escolhendo = true }
                CampoDeData(titulo: "Prazo de acerto", data: $prazo, de: envio)
            }
        } principal: {
            SecaoDeItens(carrinho: $carrinho, desfazer: desfazer)
        } depois: {
            ResumoDoLancamento(pecas: carrinho.pecas, total: carrinho.total, rotuloDoTotal: "Valor no atacado") { EmptyView() }
            Secao(titulo: "Observação (opcional)", icone: "icone-nota") {
                CampoDeObservacao(texto: $observacao)
            }
        }
    }

    private var botao: BotaoDoPasso? {
        switch passo {
        case 0:
            return revendedor.map { escolhido in BotaoDoPasso(titulo: "Continuar com \(escolhido.nome)") { irPara(1) } }
        case 1:
            let pecas = carrinho.pecas == 1 ? "1 peça" : "\(carrinho.pecas) peças"
            return BotaoDoPasso(titulo: "\(pecas) · \(Dinheiro.formatar(centavos: carrinho.total))",
                                motivo: carrinho.vazio ? "Toque no tamanho para somar a peça." : nil) { irPara(2) }
        default:
            return BotaoDoPasso(titulo: "Enviar ficha", icone: "checkmark", motivo: motivo) { Task { await gravar() } }
        }
    }

    private func irPara(_ destino: Int) { withAnimation(.rapida) { passo = destino } }

    private var fluxo: some View {
        FluxoDeLancamento(titulo: ["Revendedor", "Peças", "Prazo"][passo], modulo: .fichas, passo: $passo,
                          temDados: temDados, gravando: gravando, desfazer: desfazer, botao: botao) {
            switch passo {
            case 0:
                PassoDePessoa(caminho: "api/fichas/revendedores") {
                    revendedor = $0
                    irPara(1)
                }
            case 1: PassoDePecas(carrinho: $carrinho)
            default: finalizar
            }
        }
    }

    private var finalizar: some View {
        ScrollView {
            VStack(spacing: 12) {
                ItensDoCarrinho(carrinho: $carrinho, desfazer: desfazer)
                GrupoDeCampos {
                    HStack {
                        Label("Revendedor", systemImage: "person")
                        Spacer()
                        Button(revendedor?.nome ?? "Escolher") { escolhendo = true }.lineLimit(1)
                    }
                    .frame(minHeight: 52)
                    Divider()
                    CampoDeData(titulo: "Prazo de acerto", data: $prazo, de: envio)
                    AtalhosDePrazo(data: $prazo, partida: envio, dias: [15, 30, 60])
                    Divider()
                    CampoDeData(titulo: "Data de envio", data: $envio, ate: .now)
                    Divider()
                    CampoDeObservacao(texto: $observacao)
                }
                HStack {
                    Text("Valor no atacado").foregroundStyle(Color.suave)
                    Spacer()
                    Text(Dinheiro.formatar(centavos: carrinho.total)).font(.title2.weight(.bold)).foregroundStyle(Color.texto)
                }
                .padding(.horizontal, 4)
            }
            .padding(16)
        }
    }

    private func gravar() async {
        guard let revendedor else { return }
        gravando = true
        defer { gravando = false }
        let ficha = FichaNova(revendedorId: revendedor.id, dataDeEnvio: MesDoCalendario.hoje(envio),
                              prazo: MesDoCalendario.hoje(prazo), carrinho: carrinho, observacao: observacao)
        if await modelo.executar({
            gravada(try await repositorio.criar("api/fichas", ficha, chave: chave.para(ficha)))
        }) {
            fechar()
        }
    }
}
