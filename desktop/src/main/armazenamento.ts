import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

/** Criptografia do sistema (Keychain no macOS, DPAPI no Windows). Injetada para ser testável. */
export interface Cofre {
  disponivel(): boolean;
  cifrar(texto: string): Buffer;
  decifrar(dados: Buffer): string;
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
  constructor(
    private readonly arquivo: string,
    private readonly cofre: Cofre,
  ) {}

  ler(): string | null {
    if (!this.cofre.disponivel() || !existsSync(this.arquivo)) return null;
    try {
      return this.cofre.decifrar(readFileSync(this.arquivo));
    } catch {
      return null;
    }
  }

  gravar(token: string | null): void {
    if (token === null) {
      if (existsSync(this.arquivo)) writeFileSync(this.arquivo, "");
      return;
    }
    if (this.cofre.disponivel()) {
      gravarAtomico(this.arquivo, this.cofre.cifrar(token));
    }
  }
}
