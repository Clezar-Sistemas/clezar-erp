import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { AtualizadorDoMac, escolherZip, lerPublicacao } from "../src/main/atualizador-mac";
import { SCRIPT_DE_TROCA, podeSubstituir } from "../src/main/troca-do-app";

const conteudo = Buffer.from("pacote novo");
const sha512 = createHash("sha512").update(conteudo).digest("base64");
const feed = (versao: string, soma = sha512) => `version: ${versao}
files:
  - url: ClezarERP-${versao}-arm64-mac.zip
    sha512: ${soma}
    size: 11
  - url: ClezarERP-${versao}-arm64.dmg
    sha512: outro
    size: 22
path: ClezarERP-${versao}-arm64-mac.zip
releaseDate: '2026-12-14T00:00:00.000Z'
`;

function montar(yml: string, status = 200) {
  const buscar = vi.fn(async (url: string) => (url.endsWith(".yml") ? new Response(status === 200 ? yml : "", { status }) : new Response(conteudo)));
  const extrair = vi.fn(async (_zip: string, destino: string) => join(destino, "ClezarERP.app"));
  const substituirESair = vi.fn();
  const apagar = vi.fn(async () => undefined);
  const atualizador = new AtualizadorDoMac({
    buscar,
    versaoAtual: "0.1.0",
    arquitetura: "arm64",
    pasta: join(mkdtempSync(join(tmpdir(), "clezar-mac-")), "atualizacao"),
    apagar,
    extrair,
    substituirESair,
  });
  const eventos: string[] = [];
  for (const evento of ["update-available", "update-downloaded", "error"] as const) atualizador.on(evento, () => eventos.push(evento));
  atualizador.setFeedURL({ url: "https://erp.test/updates" });
  return { atualizador, buscar, extrair, substituirESair, apagar, eventos };
}

describe("atualizador do macOS", () => {
  it("lê o feed e escolhe o zip da arquitetura, recusando nome com caminho", () => {
    const publicacao = lerPublicacao(feed("0.1.7"))!;
    expect(publicacao.versao).toBe("0.1.7");
    expect(escolherZip(publicacao, "arm64")?.nome).toBe("ClezarERP-0.1.7-arm64-mac.zip");
    expect(escolherZip(publicacao, "x64")).toBeUndefined();
    expect(escolherZip({ versao: "1", arquivos: [{ nome: "../arm64.zip", sha512 }] }, "arm64")).toBeUndefined();
  });

  it("baixa a versão maior, confere e troca quando pedido", async () => {
    const m = montar(feed("0.1.7"));

    await m.atualizador.checkForUpdates();
    m.atualizador.quitAndInstall();

    expect(m.eventos).toEqual(["update-available", "update-downloaded"]);
    expect(m.buscar.mock.calls[1]![0]).toBe("https://erp.test/updates/ClezarERP-0.1.7-arm64-mac.zip");
    expect(readFileSync(m.extrair.mock.calls[0]![0], "utf8")).toBe("pacote novo");
    expect(m.substituirESair).toHaveBeenCalledWith(expect.stringContaining("ClezarERP.app"));
  });

  it("avisa a porcentagem quando o servidor diz o tamanho", async () => {
    const m = montar(feed("0.1.7"));
    m.buscar.mockImplementation(async (url: string) =>
      url.endsWith(".yml") ? new Response(feed("0.1.7")) : new Response(conteudo, { headers: { "content-length": String(conteudo.length) } }),
    );
    const porcentagens: number[] = [];
    m.atualizador.on("download-progress", (info) => porcentagens.push(info!.percent!));

    await m.atualizador.checkForUpdates();

    expect(porcentagens.at(-1)).toBe(100);
    expect(readFileSync(m.extrair.mock.calls[0]![0], "utf8")).toBe("pacote novo");
  });

  it("não baixa a mesma versão nem a anterior, e sem publicação não faz nada", async () => {
    for (const m of [montar(feed("0.1.0")), montar(feed("0.0.9")), montar("", 404)]) {
      await m.atualizador.checkForUpdates();
      expect(m.eventos).toEqual([]);
      expect(m.buscar).toHaveBeenCalledTimes(1);
    }
  });

  it("na versão publicada (ou mais nova), apaga o zip baixado antes; sem publicação, não mexe em nada", async () => {
    for (const versao of ["0.1.0", "0.0.9"]) {
      const m = montar(feed(versao));
      await m.atualizador.checkForUpdates();
      expect(m.apagar).toHaveBeenCalledTimes(1);
    }

    const semPublicacao = montar("", 404);
    await semPublicacao.atualizador.checkForUpdates();
    expect(semPublicacao.apagar).not.toHaveBeenCalled();

    const comNova = montar(feed("0.2.0"));
    await comNova.atualizador.checkForUpdates();
    // Baixar a versão nova limpa a pasta uma vez, para recomeçar; depois ela é o pacote pronto e não é apagada.
    expect(comNova.apagar).toHaveBeenCalledTimes(1);
    await comNova.atualizador.checkForUpdates();
    expect(comNova.apagar).toHaveBeenCalledTimes(1);
  });

  it("falha ao apagar a pasta não vira erro de atualização", async () => {
    const m = montar(feed("0.1.0"));
    m.apagar.mockRejectedValueOnce(new Error("sem permissão"));
    await expect(m.atualizador.checkForUpdates()).resolves.toBeUndefined();
    expect(m.eventos).toEqual([]);
  });

  it("arquivo diferente do publicado é recusado e nada é trocado", async () => {
    const m = montar(feed("0.1.7", "soma-errada"));

    await expect(m.atualizador.checkForUpdates()).rejects.toThrow("corrompida");
    m.atualizador.quitAndInstall();

    expect(m.eventos).toEqual(["update-available", "error"]);
    expect(m.extrair).not.toHaveBeenCalled();
    expect(m.substituirESair).not.toHaveBeenCalled();
  });
});

describe("troca do app", () => {
  const trocar = (novo: string, atual: string) => execFileSync("/bin/sh", ["-c", SCRIPT_DE_TROCA, "troca", "999999", novo, atual, "true"]);
  const pacote = (raiz: string, nome: string, versao: string) => {
    const caminho = join(raiz, nome);
    mkdirSync(caminho);
    writeFileSync(join(caminho, "versao"), versao);
    return caminho;
  };

  it("substitui o app e não deixa o antigo", () => {
    const raiz = mkdtempSync(join(tmpdir(), "clezar-troca-"));
    const atual = pacote(raiz, "ClezarERP.app", "velho");

    trocar(pacote(raiz, "novo.app", "novo"), atual);

    expect(readFileSync(join(atual, "versao"), "utf8")).toBe("novo");
    expect(existsSync(`${atual}.antigo`)).toBe(false);
  });

  it("se o novo não puder entrar, o antigo volta", () => {
    const raiz = mkdtempSync(join(tmpdir(), "clezar-troca-"));
    const atual = pacote(raiz, "ClezarERP.app", "velho");

    trocar(join(raiz, "nao-existe.app"), atual);

    expect(readFileSync(join(atual, "versao"), "utf8")).toBe("velho");
  });

  it("não tenta trocar o app aberto direto do .dmg ou translocado", () => {
    expect(podeSubstituir("/Volumes/ClezarERP/ClezarERP.app")).toBe(false);
    expect(podeSubstituir("/private/var/folders/x/AppTranslocation/y/d/ClezarERP.app")).toBe(false);
    expect(podeSubstituir(join(tmpdir(), "ClezarERP.app"))).toBe(true);
  });
});
