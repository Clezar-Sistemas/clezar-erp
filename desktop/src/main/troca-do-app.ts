import { execFile, spawn } from "node:child_process";
import { accessSync, constants, existsSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { promisify } from "node:util";

/** A parte da atualização do macOS que mexe no sistema: extrair o pacote baixado e trocar o app (ADR 0028). */
const executar = promisify(execFile);
const IDENTIFICADOR = "br.com.clezar.erp";

/**
 * Espera o app fechar ($1), troca o pacote atual ($3) pelo novo ($2) e reabre com o comando $4. O antigo só é apagado
 * depois que o novo está no lugar; se a troca falhar, ele volta.
 */
export const SCRIPT_DE_TROCA = `
n=0
while kill -0 "$1" 2>/dev/null; do
  n=$((n + 1))
  [ "$n" -gt 150 ] && exit 1
  sleep 0.2
done
antigo="$3.antigo"
rm -rf "$antigo"
mv "$3" "$antigo" || exit 1
if mv "$2" "$3"; then rm -rf "$antigo"; else mv "$antigo" "$3"; fi
"$4" "$3"
`;

/** Dá para trocar o app no lugar? Não quando roda direto do .dmg, "translocado" pelo Gatekeeper ou sem permissão na pasta. */
export function podeSubstituir(pacote: string): boolean {
  if (!pacote.endsWith(".app") || pacote.startsWith("/Volumes/") || pacote.includes("/AppTranslocation/")) return false;
  try {
    accessSync(dirname(pacote), constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

/** `rm` do sistema: o `fs` do Electron trata `app.asar` como pasta e não consegue apagar um pacote. */
export async function apagar(caminho: string): Promise<void> {
  await executar("/bin/rm", ["-rf", caminho]);
}

/** Extrai o zip e confere que veio o nosso app, com o conteúdo íntegro. Devolve o caminho do pacote. */
export async function extrair(zip: string, destino: string): Promise<string> {
  await executar("/usr/bin/ditto", ["-x", "-k", zip, destino]);
  const nome = readdirSync(destino).find((item) => item.endsWith(".app"));
  if (!nome) throw new Error("O pacote baixado não traz o app.");
  const pacote = join(destino, nome);
  const plist = join(pacote, "Contents", "Info.plist");
  if (!existsSync(plist)) throw new Error("O pacote baixado está incompleto.");
  const { stdout } = await executar("/usr/bin/plutil", ["-extract", "CFBundleIdentifier", "raw", plist]);
  if (stdout.trim() !== IDENTIFICADOR) throw new Error("O pacote baixado é de outro aplicativo.");
  await executar("/usr/bin/codesign", ["--verify", "--deep", "--strict", pacote]);
  return pacote;
}

/** Deixa o script rodando por conta própria; ele só age depois que este processo termina. */
export function trocarAoFechar(novo: string, atual: string, pid = process.pid, abrir = "/usr/bin/open"): void {
  spawn("/bin/sh", ["-c", SCRIPT_DE_TROCA, "troca", String(pid), novo, atual, abrir], { detached: true, stdio: "ignore" }).unref();
}
