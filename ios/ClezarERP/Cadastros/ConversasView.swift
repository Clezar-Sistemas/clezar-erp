import Nucleo
import SwiftUI

/// As conversas do WhatsApp da empresa; atualiza sozinha enquanto está aberta.
struct ConversasView: View {
    @Environment(\.repositorio) private var repositorio
    @Environment(ModeloDaSessao.self) private var modelo
    @State private var conversas: [Conversa] = []
    @State private var busca = ""
    @State private var carregando = true

    var body: some View {
        List(conversas) { conversa in
            NavigationLink(value: Destino.conversa(conversa)) {
                HStack(spacing: 12) {
                    Inicial(nome: conversa.titulo)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(conversa.titulo).font(.body.weight(.medium)).lineLimit(1)
                        Text(conversa.previa).font(.subheadline).foregroundStyle(Color.suave).lineLimit(1)
                    }
                    Spacer(minLength: 4)
                    if conversa.naoLidas > 0 {
                        Text("\(conversa.naoLidas)")
                            .font(.caption.weight(.bold))
                            .foregroundStyle(.white)
                            .padding(.horizontal, 8)
                            .padding(.vertical, 3)
                            .background(Modulo.whatsapp.cor, in: .capsule)
                    }
                }
            }
            .listRowBackground(Color.cartao)
        }
        .overlay {
            if carregando && conversas.isEmpty { ProgressView() }
            else if conversas.isEmpty { ContentUnavailableView("Nenhuma conversa", systemImage: "message") }
        }
        .scrollContentBackground(.hidden)
        .background(Color.fundo.ignoresSafeArea())
        .navigationTitle("WhatsApp")
        .searchable(text: $busca, placement: .navigationBarDrawer(displayMode: .always), prompt: "Nome ou telefone")
        .task(id: busca) {
            while !Task.isCancelled {
                let deuCerto = await modelo.executar {
                    conversas = try await repositorio.obter("api/whatsapp/conversas", [URLQueryItem(name: "busca", value: busca)])
                }
                carregando = false
                // Sem conexão, não fica repetindo o mesmo aviso.
                if !deuCerto { return }
                try? await Task.sleep(for: .seconds(8))
            }
        }
    }
}

/// Uma conversa: os balões e a caixa de resposta.
struct ConversaView: View {
    let conversa: Conversa

    @Environment(\.repositorio) private var repositorio
    @Environment(ModeloDaSessao.self) private var modelo
    @State private var baloes: [Balao] = []
    @State private var texto = ""
    @State private var enviando = false

    private var caminho: String { "api/whatsapp/conversas/\(conversa.id)" }

    var body: some View {
        ScrollView {
            LazyVStack(spacing: 6) {
                ForEach(baloes) { balao($0) }
            }
            .padding(12)
        }
        .defaultScrollAnchor(.bottom)
        .scrollDismissesKeyboard(.interactively)
        .background(Color.fundo.ignoresSafeArea())
        .navigationTitle(conversa.titulo)
        .navigationBarTitleDisplayMode(.inline)
        .safeAreaInset(edge: .bottom, spacing: 0) { resposta }
        .task {
            // Marcar como lida é só um aviso: se falhar, a conversa abre assim mesmo.
            let _: RegistroGravado? = try? await repositorio.enviar("\(caminho)/lida", [String: String]())
            while !Task.isCancelled {
                if !(await carregar()) { return }
                try? await Task.sleep(for: .seconds(5))
            }
        }
    }

    private func balao(_ b: Balao) -> some View {
        HStack {
            if b.enviada { Spacer(minLength: 48) }
            VStack(alignment: .leading, spacing: 4) {
                if let url = b.fotoUrl.flatMap(URL.init(string:)) {
                    AsyncImage(url: url) { $0.resizable().scaledToFit() } placeholder: { ProgressView() }
                        .frame(maxWidth: 240, maxHeight: 320)
                        .clipShape(.rect(cornerRadius: 10))
                }
                if !b.texto.isEmpty { Text(b.texto).textSelection(.enabled) }
                if let erro = b.erro { Text(erro).font(.caption).foregroundStyle(.red) }
            }
            .foregroundStyle(Color.texto)
            .padding(10)
            .background(b.enviada ? Modulo.whatsapp.cor.opacity(0.16) : Color.cartao, in: .rect(cornerRadius: 14))
            if !b.enviada { Spacer(minLength: 48) }
        }
    }

    private var resposta: some View {
        HStack(alignment: .bottom, spacing: 8) {
            TextField("Mensagem", text: $texto, axis: .vertical)
                .lineLimit(1...5)
                .padding(.horizontal, 14)
                .padding(.vertical, 10)
                .background(Color.campo, in: .rect(cornerRadius: 20))
            Button("Enviar", systemImage: "paperplane.fill") { Task { await enviar() } }
                .labelStyle(.iconOnly)
                .foregroundStyle(.white)
                .frame(width: 44, height: 44)
                .background(Modulo.whatsapp.cor, in: .circle)
                .disabled(enviando || texto.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
        }
        .padding(10)
        .background(Color.cartao)
    }

    @discardableResult
    private func carregar() async -> Bool {
        await modelo.executar { baloes = try await repositorio.obter("\(caminho)/mensagens") }
    }

    private func enviar() async {
        enviando = true
        defer { enviando = false }
        let mensagem = texto.trimmingCharacters(in: .whitespacesAndNewlines)
        let deuCerto = await modelo.executar {
            let _: RegistroGravado = try await repositorio.enviar("\(caminho)/mensagens", Resposta(texto: mensagem))
        }
        if deuCerto {
            texto = ""
            await carregar()
        }
    }
}
