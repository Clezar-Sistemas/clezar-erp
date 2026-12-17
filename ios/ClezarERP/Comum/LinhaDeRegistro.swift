import SwiftUI

/// Uma linha de lista: nome em cima, dados embaixo e o valor à direita.
struct LinhaDeRegistro: View {
    let titulo: String
    let subtitulo: String
    var valor: String?
    var selo: String?
    var tom: Color = .suave

    @Environment(\.telaAmpla) private var ampla

    var body: some View {
        if ampla {
            ViewThatFits(in: .horizontal) {
                emColunas
                empilhada
            }
        } else {
            empilhada
        }
    }

    /// No iPad os dados ficam em colunas, como nas listagens do desktop.
    private var emColunas: some View {
        HStack(spacing: 16) {
            Text(titulo).font(.body.weight(.medium)).foregroundStyle(Color.texto)
                .frame(minWidth: 210, idealWidth: 210, maxWidth: .infinity, alignment: .leading)
            Text(subtitulo).font(.subheadline).foregroundStyle(Color.suave)
                .frame(width: 270, alignment: .leading)
            Text(selo ?? "").font(.subheadline.weight(.semibold)).foregroundStyle(tom)
                .frame(width: 160, alignment: .leading)
            Text(valor ?? "").font(.body.weight(.semibold)).foregroundStyle(Color.texto)
                .frame(width: 130, alignment: .trailing)
        }
        .lineLimit(2)
        .frame(minHeight: 36)
    }

    private var empilhada: some View {
        HStack(alignment: .firstTextBaseline) {
            VStack(alignment: .leading, spacing: 3) {
                Text(titulo).font(.body.weight(.medium)).foregroundStyle(Color.texto)
                Text(subtitulo).font(.caption).foregroundStyle(Color.suave)
            }
            Spacer()
            VStack(alignment: .trailing, spacing: 3) {
                if let valor { Text(valor).font(.callout.weight(.semibold)).foregroundStyle(Color.texto) }
                if let selo { Text(selo).font(.caption2.weight(.semibold)).foregroundStyle(tom) }
            }
        }
    }
}
