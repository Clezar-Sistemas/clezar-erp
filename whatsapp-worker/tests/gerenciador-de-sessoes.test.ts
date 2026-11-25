import { describe, expect, it } from "vitest";
import { GerenciadorDeSessoes } from "../src/gerenciador-de-sessoes.js";
import { ErroDeSessao } from "../src/tipos.js";
import { ArmazemFalso, assentar, CHAVE, EMPRESA, FabricaFalsa, MENSAGEM, NUMERO, RelatorFalso } from "./falsos.js";

const rapido = { minimoMs: 0, maximoMs: 0, memoriaDeEnviados: 10, esperar: async () => undefined, sortear: () => 0 };

function montar() {
  const fabrica = new FabricaFalsa();
  const armazem = new ArmazemFalso();
  const relator = new RelatorFalso();
  const gerenciador = new GerenciadorDeSessoes(fabrica, armazem, relator, rapido);
  return { fabrica, armazem, relator, gerenciador };
}

describe("GerenciadorDeSessoes", () => {
  it("entrega as mensagens à API na ordem em que passaram, mesmo que a primeira demore a ser lida", async () => {
    const { fabrica, relator, gerenciador } = montar();
    gerenciador.iniciar(CHAVE);
    const { retornos } = fabrica.criadas[0]!;
    const base = { telefone: "5511999998888", deMim: false, tipo: "texto" as const, texto: "", em: "2026-01-01T00:00:00.000Z" };
    let terminar!: () => void;

    retornos.aoPassarMensagem(new Promise((resolver) => (terminar = () => resolver({ ...base, idNoWhatsapp: "1" }))));
    retornos.aoPassarMensagem(Promise.reject(new Error("falhou")));
    retornos.aoPassarMensagem(Promise.resolve({ ...base, idNoWhatsapp: "2" }));
    await assentar();
    expect(relator.mensagens).toHaveLength(0);
    terminar();
    await assentar();

    expect(relator.mensagens.map((m) => m.idNoWhatsapp)).toEqual(["1", "2"]);
    expect(relator.mensagens[0]).toMatchObject({ empresaId: EMPRESA, numeroId: NUMERO });
  });

  it("abre a sessão uma vez só, mesmo se pedirem de novo", () => {
    const { fabrica, gerenciador } = montar();

    gerenciador.iniciar(CHAVE);
    gerenciador.iniciar(CHAVE);

    expect(fabrica.criadas).toHaveLength(1);
    expect(fabrica.criadas[0]!.iniciada).toBe(true);
  });

  it("repassa o QR e o 'pronto' à API, com a empresa e o número", async () => {
    const { fabrica, relator, gerenciador } = montar();
    gerenciador.iniciar(CHAVE);
    const { retornos } = fabrica.criadas[0]!;

    retornos.aoReceberQr("2@QR");
    retornos.aoFicarPronta("5511988887777");
    await assentar();

    expect(relator.eventos).toEqual([
      { empresaId: EMPRESA, numeroId: NUMERO, tipo: "qr", dados: "2@QR" },
      { empresaId: EMPRESA, numeroId: NUMERO, tipo: "pronto", dados: "5511988887777" },
    ]);
  });

  it("recusa enviar sem sessão ou antes de ela ficar pronta", () => {
    const { gerenciador } = montar();
    const pedido = { mensagemId: MENSAGEM, destino: "5511999998888", texto: "Oi", fotos: [] };
    expect(() => gerenciador.enviar(CHAVE, pedido)).toThrow(ErroDeSessao);

    gerenciador.iniciar(CHAVE);
    expect(() => gerenciador.enviar(CHAVE, pedido)).toThrow(/ainda não terminou/);
  });

  it("com a sessão pronta, envia pela fila e conta o resultado à API", async () => {
    const { fabrica, relator, gerenciador } = montar();
    gerenciador.iniciar(CHAVE);
    fabrica.criadas[0]!.retornos.aoFicarPronta("5511988887777");

    gerenciador.enviar(CHAVE, { mensagemId: MENSAGEM, destino: "5511999998888", texto: "Oi", fotos: [] });
    await assentar();

    expect(fabrica.criadas[0]!.passos).toEqual(["digitando:5511999998888", "enviar:5511999998888:Oi"]);
    expect(relator.eventos.at(-1)).toEqual({ empresaId: EMPRESA, numeroId: NUMERO, tipo: "enviada", mensagemId: MENSAGEM });
  });

  it("não aceita mensagem de outra empresa para o mesmo número", () => {
    const { fabrica, gerenciador } = montar();
    gerenciador.iniciar(CHAVE);
    fabrica.criadas[0]!.retornos.aoFicarPronta("5511988887777");

    expect(() =>
      gerenciador.enviar({ empresaId: "99999999-9999-4999-8999-999999999999", numeroId: NUMERO }, { mensagemId: MENSAGEM, destino: "5511999998888", texto: "Oi", fotos: [] }),
    ).toThrow(ErroDeSessao);
  });

  it("ao desconectar, avisa a API, devolve o que estava na fila e esquece a sessão", async () => {
    const fabrica = new FabricaFalsa();
    const relator = new RelatorFalso();
    const travado = { ...rapido, esperar: () => new Promise<void>(() => undefined) }; // a 1ª mensagem fica esperando
    const g = new GerenciadorDeSessoes(fabrica, new ArmazemFalso(), relator, travado);
    g.iniciar(CHAVE);
    fabrica.criadas[0]!.retornos.aoFicarPronta("5511988887777");
    g.enviar(CHAVE, { mensagemId: MENSAGEM, destino: "5511999998888", texto: "1", fotos: [] });
    g.enviar(CHAVE, { mensagemId: "44444444-4444-4444-8444-444444444444", destino: "5511999998888", texto: "2", fotos: [] });
    await assentar();

    fabrica.criadas[0]!.retornos.aoDesconectar("LOGOUT");
    await assentar();

    expect(relator.eventos.filter((e) => e.tipo === "falhou").map((e) => e.mensagemId)).toEqual(["44444444-4444-4444-8444-444444444444"]);
    expect(relator.eventos.at(-1)).toMatchObject({ tipo: "desconectado", dados: "LOGOUT" });
    expect(fabrica.criadas[0]!.parada).toBe(true);
    expect(g.quantidade).toBe(0);
  });

  it("falha ao abrir o navegador conta como desconexão", async () => {
    const { fabrica, relator, gerenciador } = montar();
    fabrica.falharAoIniciar = new Error("Chromium não encontrado");

    gerenciador.iniciar(CHAVE);
    await assentar();

    expect(relator.eventos).toEqual([{ empresaId: EMPRESA, numeroId: NUMERO, tipo: "desconectado", dados: "Chromium não encontrado" }]);
    expect(gerenciador.quantidade).toBe(0);
  });

  it("encerrar sai da conta, apaga a sessão salva e avisa a API", async () => {
    const { fabrica, armazem, relator, gerenciador } = montar();
    gerenciador.iniciar(CHAVE);

    await gerenciador.encerrar(CHAVE);

    expect(fabrica.criadas[0]!.encerrada).toBe(true);
    expect(armazem.apagadas).toEqual([CHAVE]);
    expect(relator.tipos()).toEqual(["desconectado"]);
    expect(gerenciador.quantidade).toBe(0);
  });

  it("encerrar um número sem sessão aberta ainda limpa o que ficou em disco", async () => {
    const { armazem, relator, gerenciador } = montar();

    await gerenciador.encerrar(CHAVE);

    expect(armazem.apagadas).toEqual([CHAVE]);
    expect(relator.tipos()).toEqual(["desconectado"]);
  });

  it("se a API não conhece mais o número, descarta a sessão e apaga o que estava salvo", async () => {
    const { fabrica, armazem, relator, gerenciador } = montar();
    relator.resposta = "desconhecido";
    gerenciador.iniciar(CHAVE);

    fabrica.criadas[0]!.retornos.aoReceberQr("2@QR");
    await assentar();

    expect(fabrica.criadas[0]!.encerrada).toBe(true);
    expect(armazem.apagadas).toEqual([CHAVE]);
    expect(gerenciador.quantidade).toBe(0);
  });

  it("reabre as sessões salvas ao ligar", async () => {
    const { fabrica, armazem, gerenciador } = montar();
    armazem.salvas = [CHAVE, { empresaId: EMPRESA, numeroId: "55555555-5555-4555-8555-555555555555" }];

    expect(await gerenciador.restaurar()).toBe(2);

    expect(fabrica.criadas).toHaveLength(2);
  });

  it("ao desligar, fecha tudo mantendo as sessões salvas e devolve o que estava na fila", async () => {
    const { fabrica, armazem, gerenciador } = montar();
    gerenciador.iniciar(CHAVE);

    await gerenciador.pararTudo();

    expect(fabrica.criadas[0]!.parada).toBe(true);
    expect(fabrica.criadas[0]!.encerrada).toBe(false);
    expect(armazem.apagadas).toEqual([]);
    expect(gerenciador.quantidade).toBe(0);
  });

  it("conta à API como 'parcial' o envio que saiu pela metade", async () => {
    const fabrica = new FabricaFalsa();
    const relator = new RelatorFalso();
    const baixar = async (url: string) => ({ mimetype: "image/jpeg", dados: Buffer.from("x"), nome: url });
    const g = new GerenciadorDeSessoes(fabrica, new ArmazemFalso(), relator, { ...rapido, baixar });
    g.iniciar(CHAVE);
    fabrica.criadas[0]!.retornos.aoFicarPronta("5511988887777");
    fabrica.criadas[0]!.falharEm = "foto";

    g.enviar(CHAVE, { mensagemId: MENSAGEM, destino: "5511999998888", texto: "Oi", fotos: ["https://f/a.jpg"] });
    await assentar();

    expect(relator.eventos.at(-1)).toMatchObject({ tipo: "parcial", mensagemId: MENSAGEM });
  });

  describe("pedir para conectar de novo um número que já tem sessão", () => {
    function comRelogio() {
      const fabrica = new FabricaFalsa();
      const relator = new RelatorFalso();
      let agora = 1_000_000;
      const g = new GerenciadorDeSessoes(fabrica, new ArmazemFalso(), relator, rapido, () => agora);
      return { fabrica, relator, g, avancar: (ms: number) => (agora += ms) };
    }

    it("com um QR recente, devolve o mesmo QR à API sem abrir outro navegador", async () => {
      const { fabrica, relator, g } = comRelogio();
      g.iniciar(CHAVE);
      fabrica.criadas[0]!.retornos.aoReceberQr("2@primeiro");
      await assentar();
      relator.eventos.length = 0;

      g.iniciar(CHAVE);
      await assentar();

      expect(fabrica.criadas).toHaveLength(1);
      expect(relator.eventos).toEqual([{ empresaId: EMPRESA, numeroId: NUMERO, tipo: "qr", dados: "2@primeiro" }]);
    });

    it("com o número já pronto, conta de novo o 'pronto' (a API pode ter perdido o aviso)", async () => {
      const { fabrica, relator, g } = comRelogio();
      g.iniciar(CHAVE);
      fabrica.criadas[0]!.retornos.aoFicarPronta("5511988887777");
      await assentar();
      relator.eventos.length = 0;

      g.iniciar(CHAVE);
      await assentar();

      expect(fabrica.criadas).toHaveLength(1);
      expect(relator.eventos).toEqual([{ empresaId: EMPRESA, numeroId: NUMERO, tipo: "pronto", dados: "5511988887777" }]);
    });

    it("com o QR já velho, recomeça a sessão para gerar um novo (o WhatsApp para de renovar depois de uns minutos)", async () => {
      const { fabrica, g, avancar } = comRelogio();
      g.iniciar(CHAVE);
      fabrica.criadas[0]!.retornos.aoReceberQr("2@velho");
      await assentar();
      avancar(60_000);

      g.iniciar(CHAVE);
      await assentar();

      expect(fabrica.criadas).toHaveLength(2);
      expect(fabrica.criadas[0]!.parada).toBe(true);
      expect(fabrica.criadas[1]!.iniciada).toBe(true);
      expect(g.quantidade).toBe(1);
    });

    it("sem nenhum QR ainda mas com o navegador abrindo há pouco, espera em vez de recomeçar", async () => {
      const { fabrica, g, avancar } = comRelogio();
      g.iniciar(CHAVE);
      avancar(5_000);

      g.iniciar(CHAVE);
      await assentar();

      expect(fabrica.criadas).toHaveLength(1);
      expect(fabrica.criadas[0]!.parada).toBe(false);
    });

    it("sem nenhum QR e travada há muito tempo, recomeça", async () => {
      const { fabrica, g, avancar } = comRelogio();
      g.iniciar(CHAVE);
      avancar(120_000);

      g.iniciar(CHAVE);
      await assentar();

      expect(fabrica.criadas).toHaveLength(2);
    });
  });
});
