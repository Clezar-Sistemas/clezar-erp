import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Atualizador } from "./atualizacao";
import { menorQue } from "./versao";

type Evento = Parameters<Atualizador["on"]>[0];
type Ouvinte = Parameters<Atualizador["on"]>[1];

export interface DependenciasDoMac {
  buscar: (url: string, init?: RequestInit) => Promise<Response>;
  versaoAtual: string;
  arquitetura: string;
  /** Pasta de trabalho do download, apagada a cada versão nova. */
  pasta: string;
  apagar: (caminho: string) => Promise<void>;
  extrair: (zip: string, destino: string) => Promise<string>;
  /** Agenda a troca do app e fecha. */
  substituirESair: (pacoteNovo: string) => void;
}

export interface Publicacao {
  versao: string;
  arquivos: { nome: string; sha512: string }[];
}

/** Lê o `latest-mac.yml` que o electron-builder gera (formato fixo e pequeno: dispensa um leitor de YAML). */
export function lerPublicacao(texto: string): Publicacao | null {
  const versao = /^version:\s*['"]?([0-9.]+)/m.exec(texto)?.[1];
  if (!versao) return null;
  const arquivos = [...texto.matchAll(/-\s+url:\s*(.+?)\s*\n\s+sha512:\s*(\S+)/g)].map((m) => ({ nome: m[1]!, sha512: m[2]! }));
  return { versao, arquivos };
}

/** O zip desta arquitetura. O nome vem do índice baixado, então só vale um nome simples, sem caminho. */
export function escolherZip(publicacao: Publicacao, arquitetura: string) {
  const arm = arquitetura === "arm64";
  return publicacao.arquivos.find((a) => /^[\w. -]+\.zip$/.test(a.nome) && !a.nome.includes("..") && a.nome.includes("arm64") === arm);
}

/**
 * Atualização do macOS sem assinatura da Apple: o atualizador do Electron recusa o app, então este baixa o zip do
 * GitHub Release, confere o sha512 e troca o pacote quando o app fecha. A confiança é no repositório, por HTTPS (ADR 0028).
 */
export class AtualizadorDoMac implements Atualizador {
  autoDownload = true;
  autoInstallOnAppQuit = false;

  private readonly ouvintes: Partial<Record<Evento, Ouvinte>> = {};
  private feed = "";
  private pronto: { versao: string; pacote: string } | null = null;
  private emAndamento: Promise<void> | null = null;

  constructor(private readonly d: DependenciasDoMac) {}

  on(evento: Evento, ouvinte: Ouvinte): void {
    this.ouvintes[evento] = ouvinte;
  }

  setFeedURL(opcoes: { url: string }): void {
    this.feed = opcoes.url;
  }

  checkForUpdates(): Promise<void> {
    this.emAndamento ??= this.verificar()
      .catch((erro: unknown) => {
        this.ouvintes.error?.();
        throw erro;
      })
      .finally(() => {
        this.emAndamento = null;
      });
    return this.emAndamento;
  }

  quitAndInstall(): void {
    if (this.pronto) this.d.substituirESair(this.pronto.pacote);
  }

  private async verificar(): Promise<void> {
    const r = await this.d.buscar(`${this.feed}/latest-mac.yml`, { cache: "no-store", signal: AbortSignal.timeout(30_000) });
    // Nada publicado ainda.
    if (r.status === 404) return;
    if (!r.ok) throw new Error(`Feed de atualização respondeu ${r.status}.`);
    const publicacao = lerPublicacao(await r.text());
    if (!publicacao) return;
    if (!menorQue(this.d.versaoAtual, publicacao.versao)) {
      // Já está na versão publicada: o zip baixado antes (~110 MB) cumpriu o papel e não serve mais.
      if (!this.pronto) await this.d.apagar(this.d.pasta).catch(() => undefined);
      return;
    }
    if (this.pronto?.versao === publicacao.versao) return;

    const zip = escolherZip(publicacao, this.d.arquitetura);
    if (!zip) return;
    this.ouvintes["update-available"]?.({ version: publicacao.versao });
    if (!this.autoDownload) return;

    this.pronto = { versao: publicacao.versao, pacote: await this.baixar(zip) };
    this.ouvintes["update-downloaded"]?.({ version: publicacao.versao });
  }

  private async baixar(zip: { nome: string; sha512: string }): Promise<string> {
    const r = await this.d.buscar(`${this.feed}/${encodeURIComponent(zip.nome)}`, { signal: AbortSignal.timeout(10 * 60_000) });
    if (!r.ok) throw new Error(`Download da atualização respondeu ${r.status}.`);
    const conteudo = await this.ler(r);
    if (createHash("sha512").update(conteudo).digest("base64") !== zip.sha512) throw new Error("A atualização chegou corrompida.");

    await this.d.apagar(this.d.pasta);
    const destino = join(this.d.pasta, "novo");
    await mkdir(destino, { recursive: true });
    const arquivo = join(this.d.pasta, "atualizacao.zip");
    await writeFile(arquivo, conteudo);
    return this.d.extrair(arquivo, destino);
  }

  /** O corpo inteiro, avisando a porcentagem quando o servidor diz o tamanho. */
  private async ler(r: Response): Promise<Buffer> {
    const total = Number(r.headers.get("content-length")) || 0;
    if (!r.body || !total) return Buffer.from(await r.arrayBuffer());

    const leitor = r.body.getReader();
    const pedacos: Uint8Array[] = [];
    let recebido = 0;
    for (let parte = await leitor.read(); !parte.done; parte = await leitor.read()) {
      pedacos.push(parte.value);
      recebido += parte.value.length;
      this.ouvintes["download-progress"]?.({ percent: (recebido / total) * 100 });
    }
    return Buffer.concat(pedacos);
  }
}
