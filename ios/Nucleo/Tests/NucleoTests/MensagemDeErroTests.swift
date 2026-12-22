import Foundation
import Testing
@testable import Nucleo

private func mensagem(_ status: Int, _ corpo: String) -> String {
    MensagemDeErro.paraUsuario(status: status, corpo: Data(corpo.utf8))
}

@Test func mostraOMotivoDoCampoRecusado() {
    #expect(mensagem(400, #"{"title":"Confira.","errors":{"telefone":["Telefone inválido."]}}"#) == "Telefone inválido.")
}

@Test func erroDoServidorNuncaMostraTextoCru() {
    #expect(mensagem(500, #"{"title":"NullReferenceException"}"#).hasPrefix("Algo deu errado."))
    #expect(!mensagem(404, #"{"title":"Not Found"}"#).contains("Not Found"))
    #expect(mensagem(422, "<html>") == MensagemDeErro.generica)
}
