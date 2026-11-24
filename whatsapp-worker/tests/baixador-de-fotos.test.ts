import { describe, expect, it } from "vitest";
import { criarBaixadorDeFotos } from "../src/baixador-de-fotos.js";

const API = "http://localhost:5000";

function baixador(resposta: Response | (() => Response), chamadas: Array<{ url: string; init?: RequestInit }> = []) {
  const buscar = (async (url: URL | string, init?: RequestInit) => {
    chamadas.push({ url: String(url), init });
    return typeof resposta === "function" ? resposta() : resposta;
  }) as typeof fetch;
  return criarBaixadorDeFotos({ urlDaApi: API, buscar });
}

const imagem = (tipo = "image/jpeg", corpo: ConstructorParameters<typeof Response>[0] = "bytes", extra: Record<string, string> = {}) =>
  new Response(corpo, { status: 200, headers: { "content-type": tipo, ...extra } });

describe("criarBaixadorDeFotos", () => {
  it("baixa a foto de um https com o tipo e o nome certos, sem seguir redirecionamento", async () => {
    const chamadas: Array<{ url: string; init?: RequestInit }> = [];

    const foto = await baixador(imagem("image/png"), chamadas)("https://fotos.exemplo/emp/abc123.png");

    expect(foto).toMatchObject({ mimetype: "image/png", nome: "abc123.png" });
    expect(foto.dados.toString()).toBe("bytes");
    expect(chamadas[0]!.init?.redirect).toBe("error");
  });

  it("aceita http só da própria API (modo local)", async () => {
    await expect(baixador(imagem())(`${API}/imagens/emp/abc.jpg`)).resolves.toBeDefined();
    await expect(baixador(imagem())("http://localhost:9999/imagens/x.jpg")).rejects.toThrow(/não permitido/);
    await expect(baixador(imagem())("http://exemplo.com/x.jpg")).rejects.toThrow(/não permitido/);
  });

  it.each(["file:///etc/passwd", "ftp://x/y.jpg", "isto não é url", "javascript:alert(1)"])("recusa %s", async (url) => {
    await expect(baixador(imagem())(url)).rejects.toThrow(/endereço/);
  });

  it("recusa o que não é JPEG, PNG ou WebP, mesmo que o servidor diga que está ok", async () => {
    await expect(baixador(imagem("image/svg+xml"))("https://f/x.svg")).rejects.toThrow(/não é uma imagem/);
    await expect(baixador(imagem("text/html"))("https://f/x.jpg")).rejects.toThrow(/não é uma imagem/);
  });

  it("recusa resposta de erro, foto vazia e foto acima de 10 MB (pelo cabeçalho ou pelo conteúdo)", async () => {
    await expect(baixador(new Response("", { status: 404 }))("https://f/x.jpg")).rejects.toThrow(/404/);
    await expect(baixador(imagem("image/jpeg", ""))("https://f/x.jpg")).rejects.toThrow(/vazia/);
    await expect(baixador(imagem("image/jpeg", "x", { "content-length": String(11 * 1024 * 1024) }))("https://f/x.jpg")).rejects.toThrow(/10 MB/);
    await expect(baixador(() => imagem("image/jpeg", new Uint8Array(11 * 1024 * 1024)))("https://f/x.jpg")).rejects.toThrow(/10 MB/);
  });
});
