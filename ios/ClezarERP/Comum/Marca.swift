import Nucleo
import SwiftUI

/// O avatar com a saudação; abre o menu para sair.
struct MenuDoUsuario: View {
    var comNome = true

    @Environment(ModeloDaSessao.self) private var modelo

    var body: some View {
        let nome = modelo.sessao?.usuarioNome ?? ""
        Menu {
            Button("Sair", systemImage: "rectangle.portrait.and.arrow.right", role: .destructive) {
                Task { await modelo.sair() }
            }
        } label: {
            HStack(spacing: 8) {
                Inicial(nome: nome, tamanho: 38)
                if comNome {
                    Text("Olá, \(Text(nome).fontWeight(.semibold))")
                        .font(.subheadline).foregroundStyle(Color.texto).lineLimit(1)
                    Image(systemName: "chevron.down").font(.caption).foregroundStyle(Color.suave)
                }
            }
            .frame(minHeight: 44)
        }
        .accessibilityLabel("Menu de \(nome)")
    }
}

/// A empresa ativa; com mais de uma, abre a lista para trocar.
struct EmpresaDoTopo: View {
    var comNome = true

    @Environment(ModeloDaSessao.self) private var modelo

    var body: some View {
        let ativa = modelo.sessao?.empresaAtiva
        let outras = (modelo.sessao?.empresas ?? []).filter { $0.id != ativa?.id }
        Menu {
            Section(ativa?.nome ?? "") {
                ForEach(outras) { outra in
                    Button("Trocar para \(outra.nome)", systemImage: "building.2") {
                        Task { await modelo.selecionarEmpresa(outra.id) }
                    }
                }
            }
        } label: {
            HStack(spacing: 8) {
                LogoDaEmpresa(empresa: ativa, tamanho: comNome ? 32 : 38)
                if comNome {
                    Text(ativa?.nome ?? "").font(.subheadline).foregroundStyle(Color.suave).lineLimit(1)
                    if !outras.isEmpty { Image(systemName: "chevron.down").font(.caption2).foregroundStyle(Color.suave) }
                }
            }
            .frame(minHeight: 44)
        }
        .disabled((outras.isEmpty && comNome) || modelo.ocupado)
        .accessibilityLabel("Empresa \(ativa?.nome ?? "")")
    }
}

/// O botão do painel que abre e recolhe a barra lateral (iPad), no lugar da coruja.
struct AlternarBarra: View {
    let expandida: Bool
    let alternar: () -> Void

    var body: some View {
        Button(action: alternar) {
            Image(systemName: "sidebar.left")
                .font(.system(size: 18, weight: .regular))
                .foregroundStyle(Color.suave)
                .frame(width: 44, height: 44)
                .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(expandida ? "Recolher barra lateral" : "Expandir barra lateral")
    }
}
