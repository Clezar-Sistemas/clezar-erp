import Nucleo
import SwiftUI

/// Campo de um cadastro: rótulo em cima, caixa embaixo.
struct CampoDeCadastro: View {
    let rotulo: String
    @Binding var texto: String
    var teclado: UIKeyboardType = .default
    var maiusculas: TextInputAutocapitalization = .sentences

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(rotulo).font(.subheadline.weight(.medium)).foregroundStyle(Color.texto).accessibilityHidden(true)
            TextField(rotulo, text: $texto, prompt: Text(""), axis: .vertical)
                .keyboardType(teclado)
                .textInputAutocapitalization(maiusculas)
                .autocorrectionDisabled(teclado != .default)
                .padding(.horizontal, 12)
                .frame(minHeight: 44)
                .background(Color.campo, in: .rect(cornerRadius: 10))
        }
    }
}

/// Uma escolha de lista, com a opção de deixar em branco.
struct EscolhaDeCadastro: View {
    let rotulo: String
    @Binding var marcada: UUID?
    let opcoes: [(id: UUID, nome: String)]
    var vazio = "Escolher"

    var body: some View {
        HStack {
            Text(rotulo).foregroundStyle(Color.texto)
            Spacer()
            Picker(rotulo, selection: $marcada) {
                Text(vazio).tag(UUID?.none)
                ForEach(opcoes, id: \.id) { Text($0.nome).tag(UUID?.some($0.id)) }
            }
            .labelsHidden()
        }
        .frame(minHeight: 44)
    }
}

/// Uma linha de consulta; some quando não há o que mostrar.
struct LinhaDeConsulta: View {
    let rotulo: String
    let valor: String?

    var body: some View {
        if let valor, !valor.isEmpty {
            LabeledContent(rotulo) { Text(valor).textSelection(.enabled).multilineTextAlignment(.trailing) }
        }
    }
}
