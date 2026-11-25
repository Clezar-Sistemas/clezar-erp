import { describe, expect, it } from "vitest";
import { lerMensagem, type MensagemBruta } from "../src/leitor-de-mensagens.js";

const semLid = async () => undefined;

function bruta(parte: Partial<MensagemBruta> = {}): MensagemBruta {
  return {
    id: { _serialized: "abc" },
    from: "5511999998888@c.us",
    to: "5511977776666@c.us",
    fromMe: false,
    type: "chat",
    body: "Oi",
    timestamp: 1_700_000_000,
    getContact: async () => ({ pushname: "Maria" }),
    downloadMedia: async () => ({ data: "AAAA" }),
    ...parte,
  };
}

describe("lerMensagem", () => {
  it("traduz um texto recebido", async () => {
    expect(await lerMensagem(bruta(), semLid)).toEqual({
      idNoWhatsapp: "abc",
      telefone: "5511999998888",
      nome: "Maria",
      deMim: false,
      tipo: "texto",
      texto: "Oi",
      em: new Date(1_700_000_000_000).toISOString(),
    });
  });

  it("na enviada, o contato é o destino e não leva nome", async () => {
    const lida = await lerMensagem(bruta({ fromMe: true }), semLid);
    expect(lida).toMatchObject({ telefone: "5511977776666", deMim: true });
    expect(lida).not.toHaveProperty("nome");
  });

  it("resolve o id anônimo (@lid) para o telefone", async () => {
    const lida = await lerMensagem(bruta({ from: "123456789@lid" }), async () => "5511955554444@c.us");
    expect(lida?.telefone).toBe("5511955554444");
  });

  it.each(["5511999998888-123@g.us", "status@broadcast", "123@newsletter"])("ignora %s", async (from) => {
    expect(await lerMensagem(bruta({ from }), semLid)).toBeNull();
  });

  it("ignora recados do próprio WhatsApp", async () => {
    expect(await lerMensagem(bruta({ type: "e2e_notification" }), semLid)).toBeNull();
  });

  it("leva a foto junto e avisa dos outros tipos sem baixar nada", async () => {
    expect(await lerMensagem(bruta({ type: "image", body: "olha" }), semLid)).toMatchObject({ tipo: "foto", texto: "olha", fotoBase64: "AAAA" });
    const audio = await lerMensagem(
      bruta({
        type: "ptt",
        downloadMedia: async () => {
          throw new Error("não deveria baixar");
        },
      }),
      semLid,
    );
    expect(audio).toMatchObject({ tipo: "outro", texto: "Áudio" });
  });

  it("foto que não baixa vai sem o arquivo", async () => {
    const lida = await lerMensagem(bruta({ type: "image", downloadMedia: async () => undefined }), semLid);
    expect(lida).toMatchObject({ tipo: "foto" });
    expect(lida).not.toHaveProperty("fotoBase64");
  });
});
