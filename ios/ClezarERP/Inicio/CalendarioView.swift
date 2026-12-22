import Nucleo
import SwiftUI

/// O calendário de entregas do desktop. No iPad cada casa mostra o nome do cliente; no iPhone, um ponto.
struct CalendarioView: View {
    let verTodas: () -> Void

    @Environment(AgendaDeEntregas.self) private var agenda
    @Environment(ModeloDaSessao.self) private var modelo
    @Environment(\.revisao) private var revisao
    @Environment(\.telaAmpla) private var ampla
    /// Para que lado o mês novo entra: 1 vem da direita, -1 da esquerda.
    @State private var sentido: CGFloat = 1

    private let colunas = Array(repeating: GridItem(.flexible(), spacing: 0), count: 7)

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            cabecalho
            // Onde cabe (iPad deitado) as entregas do dia ficam ao lado do mês; senão, embaixo.
            ViewThatFits(in: .horizontal) {
                HStack(alignment: .top, spacing: 16) {
                    mesArrastavel.frame(minWidth: 620)
                    lista.frame(width: 260)
                }
                VStack(alignment: .leading, spacing: 16) {
                    mesArrastavel
                    lista
                }
            }
            legenda
        }
        .padding(ampla ? 16 : 12)
        .background(Color.cartao, in: .rect(cornerRadius: 24))
        .shadow(color: .black.opacity(0.08), radius: 8, y: 2)
        .foregroundStyle(Color.texto)
        .tint(Modulo.inicio.tinta)
        .animation(.rapida, value: agenda.diaEscolhido)
        .task(id: "\(agenda.mes.titulo)|\(revisao)") {
            if let falha = await agenda.carregar() {
                modelo.aviso = falha
                await modelo.sincronizar()
            }
        }
    }

    private var cabecalho: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Calendário de entregas").font(.title3.weight(.bold))
            HStack(spacing: 8) {
                Button("Hoje") {
                    let meses = mesesAteHoje
                    if meses != 0 { mudar(meses) }
                    agenda.diaEscolhido = MesDoCalendario.hoje()
                }
                .font(.subheadline)
                .foregroundStyle(Color.texto)
                .padding(.horizontal, 16)
                .frame(minHeight: 40)
                .overlay(Capsule().stroke(Color.bordaCampo))
                seta("Mês anterior", icone: "chevron.left", meses: -1)
                Text(agenda.mes.titulo).font(.subheadline)
                seta("Próximo mês", icone: "chevron.right", meses: 1)
                if agenda.carregando { ProgressView().controlSize(.small) }
                Spacer(minLength: 0)
            }
        }
    }

    private func mudar(_ meses: Int) {
        sentido = meses > 0 ? 1 : -1
        withAnimation(.rapida) { agenda.mudarMes(meses) }
    }

    /// O mês também troca arrastando para o lado; arrastar para cima ou para baixo continua rolando a tela.
    private var mesArrastavel: some View {
        ZStack {
            grade
                .id(agenda.mes.titulo)
                .transition(.asymmetric(insertion: .offset(x: sentido * 24).combined(with: .opacity), removal: .opacity))
        }
        .simultaneousGesture(DragGesture(minimumDistance: 30).onEnded { arrasto in
            let lado = arrasto.translation.width
            guard abs(lado) > 50, abs(lado) > abs(arrasto.translation.height) * 1.5 else { return }
            mudar(lado < 0 ? 1 : -1)
        })
        .sensoryFeedback(.selection, trigger: agenda.mes.titulo)
    }

    private var mesesAteHoje: Int {
        let hoje = MesDoCalendario(de: .now)
        return (hoje.ano - agenda.mes.ano) * 12 + hoje.mes - agenda.mes.mes
    }

    /// Uma casa da grade. O id diz o tipo: vazio e dia não podem repetir id.
    private enum Casa: Identifiable {
        case vazia(Int)
        case dia(Int)

        var id: String {
            switch self {
            case .vazia(let posicao): "vazia-\(posicao)"
            case .dia(let numero): "dia-\(numero)"
            }
        }
    }

    private var casas: [Casa] {
        let usadas = agenda.mes.vaziosNoInicio + agenda.mes.quantidadeDeDias
        return (0..<agenda.mes.vaziosNoInicio).map(Casa.vazia)
            + (1...agenda.mes.quantidadeDeDias).map(Casa.dia)
            + (usadas..<((usadas + 6) / 7 * 7)).map(Casa.vazia)
    }

    private var altura: CGFloat { ampla ? 96 : 46 }

    private var grade: some View {
        VStack(spacing: 0) {
            HStack(spacing: 0) {
                ForEach(Array(["DOM", "SEG", "TER", "QUA", "QUI", "SEX", "SÁB"].enumerated()), id: \.offset) { _, nome in
                    Text(nome).font(.caption2.weight(.semibold)).foregroundStyle(Color.suave)
                        .frame(maxWidth: .infinity, alignment: ampla ? .leading : .center)
                        .padding(.leading, ampla ? 8 : 0)
                        .padding(.vertical, 8)
                }
            }
            LazyVGrid(columns: colunas, spacing: 0) {
                ForEach(Array(casas.enumerated()), id: \.element.id) { posicao, casa in
                    Group {
                        switch casa {
                        case .vazia: Color.clear.frame(height: altura)
                        case .dia(let numero): celula(numero)
                        }
                    }
                    .background(posicao % 7 == 0 || posicao % 7 == 6 ? Color.fundo : .clear)
                    .border(Color.bordaCampo.opacity(0.7), width: 0.5)
                }
            }
        }
        .clipShape(.rect(cornerRadius: 12))
        .overlay(RoundedRectangle(cornerRadius: 12).stroke(Color.bordaCampo))
    }

    private func celula(_ dia: Int) -> some View {
        let iso = agenda.mes.iso(dia: dia)
        let entregas = agenda.porDia[iso] ?? []
        let escolhido = iso == agenda.diaEscolhido
        let hoje = iso == MesDoCalendario.hoje()
        return Button {
            agenda.diaEscolhido = iso
        } label: {
            VStack(alignment: ampla ? .leading : .center, spacing: 3) {
                Text("\(dia)")
                    .font(.footnote.weight(hoje ? .bold : .regular))
                    .foregroundStyle(hoje ? Color.white : Color.texto)
                    .frame(width: 26, height: 26)
                    .background(hoje ? Modulo.inicio.cor : .clear, in: .circle)
                if ampla {
                    ForEach(entregas.prefix(2)) { entrega in
                        HStack(spacing: 4) {
                            Circle().fill(entrega.situacao?.cor ?? .gray).frame(width: 6, height: 6)
                            Text(entrega.cliente).font(.caption2).lineLimit(1)
                        }
                        .padding(.horizontal, 5)
                        .padding(.vertical, 3)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .background(Color.campo, in: .rect(cornerRadius: 5))
                    }
                    if entregas.count > 2 { Text("+\(entregas.count - 2)").font(.caption2).foregroundStyle(Color.suave) }
                } else {
                    HStack(spacing: 2) {
                        ForEach(entregas.prefix(3)) { entrega in
                            Circle().fill(entrega.situacao?.cor ?? .gray).frame(width: 5, height: 5)
                        }
                    }
                    .frame(height: 5)
                }
            }
            .padding(ampla ? 4 : 2)
            .frame(maxWidth: .infinity, minHeight: altura, maxHeight: altura, alignment: ampla ? .topLeading : .top)
            .background(escolhido ? Color.campo.opacity(0.8) : .clear)
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Dia \(dia), \(entregas.count) entregas")
        .accessibilityAddTraits(escolhido ? .isSelected : [])
    }

    private var lista: some View {
        VStack(alignment: .leading, spacing: 8) {
            let entregas = agenda.porDia[agenda.diaEscolhido] ?? []
            Text("Encomendas do dia").font(.headline)
            if entregas.isEmpty && !agenda.carregando {
                Text("Nenhuma encomenda para \(Datas.formatar(agenda.diaEscolhido)).")
                    .font(.subheadline)
                    .foregroundStyle(Color.suave)
            }
            ForEach(entregas) { entrega in
                NavigationLink(value: Destino.encomenda(entrega.id)) {
                    HStack(spacing: 10) {
                        Circle().fill(entrega.situacao?.cor ?? .gray).frame(width: 10, height: 10)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(entrega.cliente).font(.body.weight(.medium))
                            Text([entrega.referencia, entrega.situacao?.rotulo, entrega.horaDeEntrega.map { String($0.prefix(5)) }]
                                .compactMap { $0 }.joined(separator: " · "))
                                .font(.caption)
                                .foregroundStyle(Color.suave)
                        }
                        Spacer()
                    }
                    .padding(12)
                    .background(Color.fundo, in: .rect(cornerRadius: 12))
                }
                .buttonStyle(Afundar())
            }
            Button(action: verTodas) {
                Text("Ver todas as encomendas")
                    .font(.subheadline.weight(.medium))
                    .foregroundStyle(Color.texto)
                    .frame(maxWidth: .infinity, minHeight: 46)
                    .overlay(Capsule().stroke(Color.bordaCampo))
                    .contentShape(.capsule)
            }
            .buttonStyle(Afundar())
        }
    }

    private var legenda: some View {
        LazyVGrid(columns: [GridItem(.adaptive(minimum: ampla ? 120 : 100), alignment: .leading)], alignment: .leading, spacing: 6) {
            ForEach([SituacaoDaEntrega.novo, .producao, .parcial, .pronta, .atrasada], id: \.rotulo) { situacao in
                HStack(spacing: 5) {
                    Circle().fill(situacao.cor).frame(width: 7, height: 7)
                    Text(situacao == .parcial ? "Parcial" : situacao.rotulo).font(.caption).foregroundStyle(Color.suave)
                }
            }
        }
    }

    private func seta(_ rotulo: String, icone: String, meses: Int) -> some View {
        Button(rotulo, systemImage: icone) { mudar(meses) }
            .labelStyle(.iconOnly)
            .foregroundStyle(Color.texto)
            .frame(width: 40, height: 40)
    }
}
