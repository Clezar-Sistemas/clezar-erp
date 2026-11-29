import { describe, expect, it, vi } from "vitest";
import { criarBuscadorDeFotoDoPerfil } from "../src/foto-do-perfil.js";

const baixar = vi.fn(async () => ({ mimetype: "image/jpeg", dados: Buffer.from("foto"), nome: "foto.jpg" }));

describe("foto de perfil", () => {
  it("pergunta no máximo uma vez por dia por contato", async () => {
    let agora = 0;
    const obterUrl = vi.fn(async () => "https://exemplo.test/a.jpg");
    const buscar = criarBuscadorDeFotoDoPerfil({ obterUrl, baixar, agora: () => agora });

    expect(await buscar("a@c.us")).toBe(Buffer.from("foto").toString("base64"));
    expect(await buscar("a@c.us")).toBeUndefined();
    expect(obterUrl).toHaveBeenCalledTimes(1);

    agora = 25 * 60 * 60 * 1000;
    expect(await buscar("a@c.us")).toBeDefined();
  });

  it("contato sem foto, erro ou demora não atrapalham a mensagem", async () => {
    expect(await criarBuscadorDeFotoDoPerfil({ obterUrl: async () => undefined, baixar })("a")).toBeUndefined();
    expect(await criarBuscadorDeFotoDoPerfil({ obterUrl: async () => Promise.reject(new Error("x")), baixar })("a")).toBeUndefined();
    expect(await criarBuscadorDeFotoDoPerfil({ obterUrl: () => new Promise(() => {}), baixar, prazoMs: 5 })("a")).toBeUndefined();
  });
});
