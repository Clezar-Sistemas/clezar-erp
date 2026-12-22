import Foundation

/// O que há de cada tamanho, para responder "o que tem no 4?" e mandar a resposta a um cliente.
public enum Disponibilidade {
    /// Os tamanhos das grades dos produtos ativos, com ou sem peça: números primeiro (2, 4, 10), depois as letras.
    public static func tamanhos(_ saldos: [SaldoDoProduto], grade: String?) -> [String] {
        let todos = saldos.filter { $0.ativo && (grade == nil || $0.grade == grade) }.flatMap(\.tamanhos).map(\.tamanho)
        return Set(todos).sorted { ordem($0) < ordem($1) }
    }

    public static func grades(_ saldos: [SaldoDoProduto]) -> [String] {
        Set(saldos.filter(\.ativo).map(\.grade)).sorted()
    }

    /// Os produtos ativos que têm o tamanho na grade: os com peça livre primeiro, cada parte por nome.
    public static func produtos(_ saldos: [SaldoDoProduto], tamanho: String, grade: String?) -> [SaldoDoProduto] {
        saldos.filter { $0.ativo && (grade == nil || $0.grade == grade) && $0.tamanhos.contains { $0.tamanho == tamanho } }
            .sorted {
                let (um, outro) = ($0.livres(no: tamanho) > 0, $1.livres(no: tamanho) > 0)
                return um != outro ? um : $0.produto.localizedCompare($1.produto) == .orderedAscending
            }
    }

    /// O texto do WhatsApp: o cliente vê nome e preço, nunca quantas peças há.
    /// Só diz "disponíveis" quando todos os escolhidos têm peça.
    public static func mensagem(tamanho: String, itens: [(nome: String, preco: Decimal)], todosComPeca: Bool = true) -> String {
        "*\(todosComPeca ? "Disponíveis no tamanho" : "Tamanho") \(tamanho)*\n"
            + itens.map { "• \($0.nome): \(Dinheiro.formatar($0.preco))" }.joined(separator: "\n")
    }

    private static let letras = ["RN", "PP", "P", "M", "G", "GG", "XG", "XGG", "EG", "EGG", "G1", "G2", "G3", "G4"]

    private static func ordem(_ tamanho: String) -> (Int, Int, String) {
        if let numero = Int(tamanho) { return (0, numero, tamanho) }
        return (1, letras.firstIndex(of: tamanho.uppercased()) ?? letras.count, tamanho)
    }
}
