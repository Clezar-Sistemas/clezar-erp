import Nucleo
import SwiftUI

extension SituacaoDaEntrega {
    var cor: Color {
        switch self {
        case .novo: .gray
        case .producao: .orange
        case .parcial: .yellow
        case .pronta: .green
        case .atrasada: .red
        }
    }
}
