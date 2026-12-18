import SwiftUI

/// Os módulos da barra lateral do iPad, na ordem do desktop (só os que já têm tela no app).
enum ModuloDaBarra: CaseIterable, Identifiable {
    case inicio, vendas, encomendas, fichas, estoque, financeiro

    var id: Self { self }

    var rotulo: String {
        switch self {
        case .inicio: "Início"
        case .vendas: "Vendas"
        case .encomendas: "Encomendas"
        case .fichas: "Fichas"
        case .estoque: "Estoque"
        case .financeiro: "Financeiro"
        }
    }

    var icone: String {
        switch self {
        case .inicio: "icone-inicio"
        case .vendas: "icone-vendas"
        case .encomendas: "icone-encomendas"
        case .fichas: "icone-fichas"
        case .estoque: "icone-estoque"
        case .financeiro: "icone-financeiro"
        }
    }

    var cores: Modulo {
        switch self {
        case .inicio: .inicio
        case .vendas: .vendas
        case .encomendas: .encomendas
        case .fichas: .fichas
        case .estoque: .estoque
        case .financeiro: .financeiro
        }
    }

    init(_ tipo: TipoDePedido) {
        switch tipo {
        case .vendas: self = .vendas
        case .encomendas: self = .encomendas
        case .fichas: self = .fichas
        }
    }
}
