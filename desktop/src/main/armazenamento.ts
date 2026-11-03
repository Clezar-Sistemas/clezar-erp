import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

/** Criptografia do sistema (Keychain no macOS, DPAPI no Windows). Injetada para ser testável. */
export interface Cofre {
  disponivel(): boolean;
  cifrar(texto: string): Promise<Buffer>;
  /** `recifrar`: a chave do sistema mudou e o dado deve ser regravado com a atual. */
  decifrar(dados: Buffer): Promise<{ texto: string; recifrar: boolean }>;
}

function gravarAtomico(arquivo: string, conteudo: string | Buffer): void {
  mkdirSync(dirname(arquivo), { recursive: true });
  const temporario = `${arquivo}.tmp`;
  writeFileSync(temporario, conteudo, { mode: 0o600 });
  renameSync(temporario, arquivo);
}

export class ConfigLocal {
  /** `padrao`: servidor usado enquanto nenhum foi escolhido (só no desenvolvimento local). */
  constructor(
    private readonly arquivo: string,
    private readonly padrao: string | null = null,
  ) {}

  servidor(): string | null {
    try {
      const dados = JSON.parse(readFileSync(this.arquivo, "utf8")) as { servidor?: unknown };
      return typeof dados.servidor === "string" ? dados.servidor : this.padrao;
    } catch {
      return this.padrao;
    }
  }

  definirServidor(url: string): void {
    gravarAtomico(this.arquivo, JSON.stringify({ servidor: url }));
  }
}

/** Refresh token guardado cifrado em disco. Sem cofre do sistema, nada é gravado (a sessão fica só em memória). */
export class RefreshTokenGuardado {
  /** Gravações em fila: uma só por vez e na ordem pedida, já que a cifragem é assíncrona. */
  private fila: Promise<void> = Promise.resolve();

  constructor(
    private readonly arquivo: string,
    private readonly cofre: Cofre,
  ) {}

  async ler(): Promise<string | null> {
    if (!this.cofre.disponivel() || !existsSync(this.arquivo)) return null;
    try {
      const { texto, recifrar } = await this.cofre.decifrar(readFileSync(this.arquivo));
      if (recifrar) await this.gravar(texto);
      return texto;
    } catch {
      return null;
    }
  }

  gravar(token: string | null): Promise<void> {
    const gravacao = this.fila.then(() => this.gravarAgora(token));
    this.fila = gravacao.catch(() => undefined);
    return gravacao;
  }

  private async gravarAgora(token: string | null): Promise<void> {
    if (token === null) {
      if (existsSync(this.arquivo)) writeFileSync(this.arquivo, "");
      return;
    }
    if (this.cofre.disponivel()) {
      gravarAtomico(this.arquivo, await this.cofre.cifrar(token));
    }
  }
}
