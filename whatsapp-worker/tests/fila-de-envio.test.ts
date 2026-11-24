import { describe, expect, it } from "vitest";
import { FilaDeEnvio, type OpcoesDaFila } from "../src/fila-de-envio.js";
import type { PedidoDeEnvio, ResultadoDoEnvio } from "../src/tipos.js";
import { assentar, RemetenteFalso } from "./falsos.js";

const pedido = (n: number, fotos: string[] = [], texto = `texto ${n}`): PedidoDeEnvio => ({ mensagemId: `m${n}`, destino: "5511999998888", texto, fotos });
const baixarFalso = async (url: string) => ({ mimetype: "image/jpeg", dados: Buffer.from("x"), nome: `${url.split("/").pop()}` });

function montar(remetente = new RemetenteFalso(), sobrescrever: Partial<OpcoesDaFila> = {}) {
  const esperas: number[] = [];
  const resultados: Array<[string, ResultadoDoEnvio]> = [];
  const opcoes: OpcoesDaFila = {
    minimoMs: 1000,
    maximoMs: 5000,
    memoriaDeEnviados: 1000,
    esperar: async (ms) => {
      esperas.push(ms);
      remetente.passos.push(`esperar:${ms}`);
    },
    sortear: (minimo, maximo) => (minimo + maximo) / 2,
    ...sobrescrever,
  };
  const fila = new FilaDeEnvio(remetente, (p, r) => void resultados.push([p.mensagemId, r]), opcoes);
  return { fila, remetente, esperas, resultados };
}

describe("FilaDeEnvio", () => {
  it("mostra digitando, espera e só então envia, uma mensagem de cada vez e na ordem", async () => {
    const { fila, remetente, resultados } = montar();

    fila.enfileirar(pedido(1));
    fila.enfileirar(pedido(2));
    await assentar();

    expect(remetente.passos).toEqual([
      "digitando:5511999998888",
      "esperar:3000",
      "enviar:5511999998888:texto 1",
      "digitando:5511999998888",
      "esperar:3000",
      "enviar:5511999998888:texto 2",
    ]);
    expect(resultados).toEqual([
      ["m1", { ok: true }],
      ["m2", { ok: true }],
    ]);
  });

  it("sorteia a espera entre o mínimo e o máximo configurados", async () => {
    const sorteios: Array<[number, number]> = [];
    const { fila } = montar(new RemetenteFalso(), {
      sortear: (minimo, maximo) => {
        sorteios.push([minimo, maximo]);
        return 1234;
      },
    });

    fila.enfileirar(pedido(1));
    await assentar();

    expect(sorteios).toEqual([[1000, 5000]]);
  });

  it("não envia duas ao mesmo tempo, mesmo com o envio demorando", async () => {
    const remetente = new RemetenteFalso();
    let simultaneas = 0;
    let maximo = 0;
    const original = remetente.enviar.bind(remetente);
    remetente.enviar = async (destino, texto) => {
      simultaneas++;
      maximo = Math.max(maximo, simultaneas);
      await assentar();
      await original(destino, texto);
      simultaneas--;
    };
    const { fila, resultados } = montar(remetente);

    for (let i = 1; i <= 4; i++) fila.enfileirar(pedido(i));
    await new Promise((resolver) => setTimeout(resolver, 20));

    expect(maximo).toBe(1);
    expect(resultados).toHaveLength(4);
  });

  it("conta a falha (número sem WhatsApp) e segue para a próxima sem enviar a que falhou", async () => {
    const remetente = new RemetenteFalso();
    remetente.falharEm = "digitando";
    const { fila, resultados } = montar(remetente);

    fila.enfileirar(pedido(1));
    await assentar();
    remetente.falharEm = null;
    fila.enfileirar(pedido(2));
    await assentar();

    expect(resultados[0]).toEqual(["m1", { ok: false, erro: "Esse número não tem WhatsApp." }]);
    expect(resultados[1]).toEqual(["m2", { ok: true }]);
    expect(remetente.passos).not.toContain("enviar:5511999998888:texto 1");
  });

  it("ignora o pedido repetido enquanto ele ainda está na fila", async () => {
    const { fila, remetente } = montar();

    fila.enfileirar(pedido(1));
    fila.enfileirar(pedido(1));
    await assentar();

    expect(remetente.passos.filter((p) => p.startsWith("enviar:"))).toHaveLength(1);
  });

  it("não reenvia o que já foi enviado: só confirma de novo", async () => {
    const { fila, remetente, resultados } = montar();
    fila.enfileirar(pedido(1));
    await assentar();

    fila.enfileirar(pedido(1)); // a API repetiu (a confirmação dela se perdeu)
    await assentar();

    expect(remetente.passos.filter((p) => p.startsWith("enviar:"))).toHaveLength(1);
    expect(resultados).toEqual([
      ["m1", { ok: true }],
      ["m1", { ok: true }],
    ]);
  });

  it("devolve como falha o que não saiu quando a fila para", async () => {
    const { fila, resultados } = montar(new RemetenteFalso(), { esperar: () => new Promise(() => undefined) }); // a 1ª trava na espera
    fila.enfileirar(pedido(1));
    fila.enfileirar(pedido(2));
    fila.enfileirar(pedido(3));
    await assentar();

    await fila.parar("O número desconectou.");

    expect(resultados).toEqual([
      ["m2", { ok: false, erro: "O número desconectou." }],
      ["m3", { ok: false, erro: "O número desconectou." }],
    ]);
    fila.enfileirar(pedido(4));
    expect(fila.tamanho).toBe(1); // só a que já estava em andamento
  });

  it("um erro no aviso não para a fila", async () => {
    const remetente = new RemetenteFalso();
    const feitos: string[] = [];
    const fila = new FilaDeEnvio(
      remetente,
      (p) => {
        feitos.push(p.mensagemId);
        throw new Error("API fora do ar");
      },
      { minimoMs: 0, maximoMs: 0, memoriaDeEnviados: 10, esperar: async () => undefined, sortear: () => 0 },
    );

    fila.enfileirar(pedido(1));
    fila.enfileirar(pedido(2));
    await assentar();

    expect(feitos).toEqual(["m1", "m2"]);
  });

  it("esquece os envios mais antigos além da memória", async () => {
    const { fila, remetente } = montar(new RemetenteFalso(), { memoriaDeEnviados: 2 });
    for (let i = 1; i <= 3; i++) fila.enfileirar(pedido(i));
    await assentar();

    fila.enfileirar(pedido(1)); // já saiu da memória: é tratada como nova
    await assentar();

    expect(remetente.passos.filter((p) => p.startsWith("enviar:"))).toHaveLength(4);
  });

  describe("com fotos", () => {
    it("baixa as fotos antes de tudo e envia o texto e depois cada foto, cada parte com o seu digitando e a sua espera", async () => {
      const { fila, remetente, resultados } = montar(new RemetenteFalso(), { baixar: baixarFalso });

      fila.enfileirar(pedido(1, ["https://f/a.jpg", "https://f/b.jpg"]));
      await assentar();

      expect(remetente.passos).toEqual([
        "digitando:5511999998888", "esperar:3000", "enviar:5511999998888:texto 1",
        "digitando:5511999998888", "esperar:3000", "foto:5511999998888:a.jpg",
        "digitando:5511999998888", "esperar:3000", "foto:5511999998888:b.jpg",
      ]);
      expect(resultados).toEqual([["m1", { ok: true }]]);
    });

    it("mensagem só de fotos não envia texto", async () => {
      const { fila, remetente } = montar(new RemetenteFalso(), { baixar: baixarFalso });

      fila.enfileirar(pedido(1, ["https://f/a.jpg"], "  "));
      await assentar();

      expect(remetente.passos.filter((p) => p.startsWith("enviar:"))).toEqual([]);
      expect(remetente.passos).toContain("foto:5511999998888:a.jpg");
    });

    it("se uma foto não baixa, nada é enviado e a falha pode ser repetida", async () => {
      const { fila, remetente, resultados } = montar(new RemetenteFalso(), {
        baixar: async (url) => {
          if (url.endsWith("b.jpg")) throw new Error("o servidor respondeu 404.");
          return baixarFalso(url);
        },
      });

      fila.enfileirar(pedido(1, ["https://f/a.jpg", "https://f/b.jpg"]));
      await assentar();

      expect(remetente.passos).toEqual([]);
      expect(resultados).toEqual([["m1", { ok: false, erro: "Não foi possível baixar a foto 2: o servidor respondeu 404." }]]);
    });

    it("se o texto foi e uma foto falhou, avisa que foi parcial (não repetir a mensagem inteira)", async () => {
      const remetente = new RemetenteFalso();
      remetente.falharEm = "foto";
      const { fila, resultados } = montar(remetente, { baixar: baixarFalso });

      fila.enfileirar(pedido(1, ["https://f/a.jpg"]));
      await assentar();

      expect(resultados[0]![1]).toMatchObject({ ok: false, parcial: true });
      expect(resultados[0]![1].erro).toMatch(/a foto 1 falhou/);
    });

    it("falha na primeira parte não é parcial: nada chegou ao cliente", async () => {
      const remetente = new RemetenteFalso();
      remetente.falharEm = "enviar";
      const { fila, resultados } = montar(remetente, { baixar: baixarFalso });

      fila.enfileirar(pedido(1, ["https://f/a.jpg"]));
      await assentar();

      expect(resultados[0]![1]).toEqual({ ok: false, erro: "Falha ao enviar." });
    });

    it("sem baixador configurado, mensagem com foto falha em vez de enviar só o texto", async () => {
      const { fila, remetente, resultados } = montar();

      fila.enfileirar(pedido(1, ["https://f/a.jpg"]));
      await assentar();

      expect(remetente.passos).toEqual([]);
      expect(resultados[0]![1].ok).toBe(false);
    });
  });
});
