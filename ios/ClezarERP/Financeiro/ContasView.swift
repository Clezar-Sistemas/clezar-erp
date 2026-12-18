import Nucleo
import SwiftUI

struct ContasView: View {
    private enum Lado: String, CaseIterable { case receber = "A receber", pagar = "A pagar" }

    @State private var lado = Lado.receber
    @State private var busca = ""

    var body: some View {
        VStack(spacing: 0) {
            Picker("Lado", selection: $lado) {
                ForEach(Lado.allCases, id: \.self) { Text($0.rawValue).tag($0) }
            }
            .pickerStyle(.segmented)
            .padding(.horizontal)
            ListaPaginada(caminho: "api/financeiro/contas-a-\(lado == .receber ? "receber" : "pagar")",
                          ordenar: "vencimento:desc", vazio: "Nenhuma conta", busca: busca) { (c: Conta) in
                LinhaDeRegistro(titulo: c.pessoa ?? c.fornecedor ?? c.descricao,
                                subtitulo: "\(c.referencia) · \(c.parcela)/\(c.totalDeParcelas) · vence \(Datas.formatar(c.vencimento))",
                                valor: Dinheiro.formatar(c.saldo), selo: c.atrasado ? "Atrasada" : c.status,
                                tom: c.atrasado ? .red : .suave)
            }
            .id(lado)
        }
        .background(Color.fundo.ignoresSafeArea())
        .navigationTitle("A receber e pagar")
        .searchable(text: $busca, prompt: "Nome ou número")
    }
}
