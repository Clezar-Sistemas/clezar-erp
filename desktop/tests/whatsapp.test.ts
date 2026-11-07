import { mkdtemp, mkdir, readdir, rm, utimes, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EnvioDeWhatsapp, nomeDeArquivo, telefoneParaWhatsapp, VALIDADE_DAS_FOTOS_MS } from "../src/main/whatsapp";

describe("telefone do WhatsApp", () => {
  it("põe o 55 na frente de DDD + número e aceita o que já vem com ele", () => {
    expect(telefoneParaWhatsapp("(11) 98765-4321")).toBe("5511987654321");
    expect(telefoneParaWhatsapp("1133334444")).toBe("551133334444");
    expect(telefoneParaWhatsapp("5511987654321")).toBe("5511987654321");
  });

  it("recusa o incompleto ou de outro país", () => {
    expect(telefoneParaWhatsapp("98765")).toBeNull();
    expect(telefoneParaWhatsapp("")).toBeNull();
    expect(telefoneParaWhatsapp(undefined)).toBeNull();
    expect(telefoneParaWhatsapp("3511987654321")).toBeNull();
  });
});

describe("nome de arquivo", () => {
  it("tira o que o Windows, o macOS ou o Linux não aceitam", () => {
    expect(nomeDeArquivo('REF/001: "Pijama" <longo>?')).toBe("REF 001 Pijama longo");
    expect(nomeDeArquivo("nome com ponto no fim...")).toBe("nome com ponto no fim");
    expect(nomeDeArquivo("")).toBe("foto");
    expect(nomeDeArquivo(undefined)).toBe("foto");
    expect(nomeDeArquivo("a".repeat(200))).toHaveLength(80);
  });
});

const IMAGEM = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);

function resposta(corpo: Uint8Array<ArrayBuffer> | string, tipo = "image/jpeg", status = 200): Response {
  return new Response(corpo, { status, headers: { "content-type": tipo } });
}

describe("envio de fotos pelo WhatsApp", () => {
  let base: string;
  let agora: number;
  const abrirPasta = vi.fn(async (_c: string) => "");
  const abrirLink = vi.fn(async (_u: string) => undefined);
  const buscar = vi.fn(async (_u: string) => resposta(IMAGEM));

  function envio(servidor: string | null = null) {
    return new EnvioDeWhatsapp({ pastaBase: base, buscar, agora: () => agora, abrirPasta, abrirLink, servidor: () => servidor });
  }

  beforeEach(async () => {
    base = join(await mkdtemp(join(tmpdir(), "clezar-teste-")), "clezar-whatsapp");
    agora = 1_700_000_000_000;
    abrirPasta.mockClear().mockResolvedValue("");
    abrirLink.mockClear().mockResolvedValue(undefined);
    buscar.mockReset().mockImplementation(async () => resposta(IMAGEM));
  });
  afterEach(async () => {
    await rm(join(base, ".."), { recursive: true, force: true });
  });

  const PEDIDO = {
    telefone: "(11) 98765-4321",
    texto: "Olá! Seguem os pijamas",
    fotos: [
      { url: "https://fotos.exemplo/a.jpg", nome: "A-1 Pijama longo" },
      { url: "https://fotos.exemplo/b.png", nome: "B-2 Pijama curto" },
    ],
  };

  it("salva as fotos na ordem, abre a pasta e depois a conversa com a mensagem pronta", async () => {
    buscar.mockImplementationOnce(async () => resposta(IMAGEM, "image/jpeg")).mockImplementationOnce(async () => resposta(IMAGEM, "image/png"));
    const r = await envio().enviar(PEDIDO);

    expect(r).toEqual({ ok: true, fotos: 2, semFoto: [] });
    const [pasta] = abrirPasta.mock.calls[0]!;
    expect((await readdir(pasta)).sort()).toEqual(["1 - A-1 Pijama longo.jpg", "2 - B-2 Pijama curto.png"]);
    // Direto no aplicativo do WhatsApp, sem passar pelo navegador.
    expect(abrirLink).toHaveBeenCalledTimes(1);
    expect(abrirLink).toHaveBeenCalledWith(`whatsapp://send?phone=5511987654321&text=${encodeURIComponent("Olá! Seguem os pijamas")}`);
    expect(abrirPasta.mock.invocationCallOrder[0]!).toBeLessThan(abrirLink.mock.invocationCallOrder[0]!);
  });

  it("segue com as fotos que baixaram e conta as que falharam", async () => {
    buscar.mockImplementationOnce(async () => resposta("erro", "text/html", 500));
    const r = await envio().enviar(PEDIDO);

    expect(r).toEqual({ ok: true, fotos: 1, semFoto: ["A-1 Pijama longo"] });
    expect(await readdir(abrirPasta.mock.calls[0]![0])).toEqual(["2 - B-2 Pijama curto.jpg"]);
  });

  it("não abre nada, nem deixa pasta, se nenhuma foto baixar", async () => {
    buscar.mockImplementation(async () => resposta("", "image/jpeg", 404));
    const r = await envio().enviar(PEDIDO);

    expect(r.ok).toBe(false);
    expect(abrirPasta).not.toHaveBeenCalled();
    expect(abrirLink).not.toHaveBeenCalled();
    expect(await readdir(base)).toEqual([]);
  });

  it("recusa telefone incompleto antes de baixar qualquer coisa", async () => {
    const r = await envio().enviar({ ...PEDIDO, telefone: "98765" });

    expect(r).toMatchObject({ ok: false, erro: expect.stringContaining("telefone") });
    expect(buscar).not.toHaveBeenCalled();
  });

  it("só baixa de https ou do servidor configurado (o renderer não escolhe qualquer endereço)", async () => {
    const r = await envio("http://192.168.0.10:5000").enviar({
      ...PEDIDO,
      fotos: [
        { url: "http://exemplo.com/a.jpg", nome: "fora" },
        { url: "file:///etc/passwd", nome: "arquivo" },
        { url: "http://192.168.0.10:5000/imagens/x.jpg", nome: "do servidor" },
      ],
    });

    expect(r).toEqual({ ok: true, fotos: 1, semFoto: [] });
    expect(buscar).toHaveBeenCalledTimes(1);
    expect(buscar.mock.calls[0]![0]).toBe("http://192.168.0.10:5000/imagens/x.jpg");
  });

  it("sem o aplicativo instalado, abre a conversa pelo wa.me", async () => {
    abrirLink.mockRejectedValueOnce(new Error("sem aplicativo"));
    const r = await envio().enviar(PEDIDO);

    expect(r).toMatchObject({ ok: true });
    expect(abrirLink).toHaveBeenCalledTimes(2);
    expect(abrirLink.mock.calls[1]![0]).toBe(`https://wa.me/5511987654321?text=${encodeURIComponent("Olá! Seguem os pijamas")}`);
  });

  it("avisa se nenhum dos dois endereços abre, mas as fotos já estão na pasta", async () => {
    abrirLink.mockRejectedValue(new Error("nada abre"));
    const r = await envio().enviar(PEDIDO);

    expect(r).toMatchObject({ ok: false, erro: expect.stringContaining("fotos estão na pasta") });
  });

  it("não aceita o que não é imagem", async () => {
    buscar.mockImplementation(async () => resposta("<html>", "text/html"));
    const r = await envio().enviar(PEDIDO);
    expect(r.ok).toBe(false);
  });

  it("um envio novo apaga o anterior", async () => {
    await envio().enviar(PEDIDO);
    const primeira = abrirPasta.mock.calls[0]![0];
    agora += 5_000;
    await envio().enviar(PEDIDO);

    expect(existsSync(primeira)).toBe(false);
    expect(await readdir(base)).toHaveLength(1);
  });

  it("apaga só o que tem mais de 1 hora", async () => {
    const velha = join(base, "envio-1");
    const nova = join(base, "envio-2");
    const alheia = join(base, "outra-coisa");
    for (const p of [velha, nova, alheia]) {
      await mkdir(p, { recursive: true });
      await writeFile(join(p, "f.jpg"), "x");
    }
    const hora = (agora - VALIDADE_DAS_FOTOS_MS - 60_000) / 1000;
    await utimes(velha, hora, hora);
    await utimes(nova, agora / 1000, agora / 1000);

    await envio().limparAntigas();

    expect(existsSync(velha)).toBe(false);
    expect(existsSync(nova)).toBe(true);
    // O que o app não criou não é mexido.
    expect(existsSync(alheia)).toBe(true);
  });

  it("limpa tudo ao fechar, e não reclama se a pasta nem existe", async () => {
    await envio().enviar(PEDIDO);
    envio().limparTudoAoSair();
    expect(existsSync(base)).toBe(false);
    expect(() => envio().limparTudoAoSair()).not.toThrow();
    await expect(envio().limparAntigas()).resolves.toBeUndefined();
  });
});
