import SwiftUI

/// Campo com rótulo acima e contorno, como nas telas de entrada do desktop. Em senha, o olho mostra o que foi digitado.
struct CampoDeEntrada: View {
    let rotulo: String
    @Binding var texto: String
    var senha = false
    @State private var visivel = false

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(rotulo)
                .font(.subheadline.weight(.medium))
                .accessibilityHidden(true)
            HStack {
                Group {
                    if senha && !visivel {
                        SecureField(rotulo, text: $texto, prompt: Text(""))
                    } else {
                        TextField(rotulo, text: $texto, prompt: Text(""))
                    }
                }
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
                if senha {
                    Button(visivel ? "Esconder senha" : "Mostrar senha", systemImage: visivel ? "eye.slash" : "eye") {
                        visivel.toggle()
                    }
                    .labelStyle(.iconOnly)
                    .foregroundStyle(Color.suave)
                }
            }
            .padding(.horizontal, 14)
            .frame(minHeight: 48)
            .overlay(RoundedRectangle(cornerRadius: 12).stroke(Color.bordaCampo))
        }
    }
}
