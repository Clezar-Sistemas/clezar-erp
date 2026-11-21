/**
 * Os logos de bancos e bandeiras de cartão, em `assets/logos/`: `bancos/<código>-<nome>/` (código do Banco Central), `bandeiras/<nome>/`
 * e `operadoras/<nome>/` (ainda sem tela). Marca sem arquivo aqui não tem logo: quem desenha cai num ícone genérico.
 */
const ARQUIVOS = import.meta.glob("../../assets/logos/**/*.{png,svg}", { eager: true, query: "?url", import: "default" }) as Record<string, string>;

/** O caminho de dentro de `assets/logos` ("bandeiras/visa/brandmark-blue.png") para a URL do arquivo. */
const POR_CAMINHO: Record<string, string> = Object.fromEntries(Object.entries(ARQUIVOS).map(([caminho, url]) => [caminho.replace(/^.*\/assets\/logos\//, ""), url]));

/** Qual arquivo de cada bandeira usar (a `Bandeira` da tabela de taxas). `Qualquer` e `Outras` não são marca, então não têm logo. */
const ARQUIVO_DA_BANDEIRA: Record<string, string> = {
  Visa: "bandeiras/visa/brandmark-blue.png",
  Mastercard: "bandeiras/mastercard/symbol.svg",
  Elo: "bandeiras/elo/logo.png",
  Hipercard: "bandeiras/hipercard/logo.png",
  Amex: "bandeiras/amex/symbol.svg",
  Diners: "bandeiras/diners/logo.png",
};

/** Dos arquivos da pasta de um banco, o primeiro desta lista que existir (o mais nítido e o mais reconhecível vem antes). */
const PREFERENCIA_DO_BANCO = ["brandmark.png", "logo.png", "symbol.svg", "horizontal.png"];

export function logoDaBandeira(bandeira: string): string | undefined {
  const arquivo = ARQUIVO_DA_BANDEIRA[bandeira];
  return arquivo ? POR_CAMINHO[arquivo] : undefined;
}

export function logoDoBanco(codigo: string): string | undefined {
  const pasta = Object.keys(POR_CAMINHO)
    .map((c) => c.split("/"))
    .find(([tipo, nome]) => tipo === "bancos" && nome?.startsWith(`${codigo}-`))?.[1];
  if (!pasta) return undefined;
  for (const nome of PREFERENCIA_DO_BANCO) {
    const url = POR_CAMINHO[`bancos/${pasta}/${nome}`];
    if (url) return url;
  }
  return undefined;
}
