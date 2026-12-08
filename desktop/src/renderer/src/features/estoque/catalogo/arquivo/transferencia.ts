import { baixar } from "@/shared/lib/baixar";
import { criarModelo, enviarImagemDoModelo, obterImagensDoModelo, obterModelo } from "../api";
import { lerDocumento, type Documento } from "../modelo";
import { MODELO_PADRAO } from "../modeloPadrao";
import { chavesDasImagens, escreverArquivo, trocarImagens, type ArquivoDeModelo } from "./formato";
import { guiaParaIa } from "./guiaParaIa";

const TENTATIVAS_DE_NOME = 20;

const nomeDeArquivo = (nome: string) => nome.replace(/[\\/:*?"<>|]+/g, " ").trim() || "modelo";

async function carregar(id: string): Promise<{ nome: string; documento: Documento } | null> {
  const { registro } = await obterModelo(id);
  const documento = lerDocumento(registro?.documento);
  return registro && documento ? { nome: registro.nome, documento } : null;
}

export async function exportarModelo(id: string): Promise<boolean> {
  const [modelo, imagens] = await Promise.all([carregar(id), obterImagensDoModelo(id)]);
  if (!modelo || !imagens) return false;
  baixar(`${nomeDeArquivo(modelo.nome)}.modelo.json`, escreverArquivo({ ...modelo, imagens }), "application/json");
  return true;
}

/** Sem `id`, o exemplo é o modelo que já vem pronto. */
export async function exportarParaIa(id?: string): Promise<boolean> {
  const modelo = id ? await carregar(id) : { nome: "Meu catálogo", documento: MODELO_PADRAO };
  if (!modelo) return false;
  baixar(`Pedir à IA - ${nomeDeArquivo(modelo.nome)}.md`, guiaParaIa(modelo.nome, modelo.documento), "text/markdown");
  return true;
}

export type Importacao = { ok: true; id: string; nome: string; semImagem: number } | { ok: false; erro: string };

/** Cria um modelo novo na empresa atual, enviando para ela as imagens que vieram no arquivo. */
export async function importarModelo(arquivo: ArquivoDeModelo): Promise<Importacao> {
  const novas = new Map<string, string>();
  let semImagem = 0;
  for (const chave of chavesDasImagens(arquivo.documento)) {
    const conteudo = arquivo.imagens[chave];
    const enviada = conteudo ? await enviarImagemDoModelo(conteudo) : null;
    if (enviada) novas.set(chave, enviada.chave);
    else semImagem++;
  }
  const documento = trocarImagens(arquivo.documento, (chave) => novas.get(chave));

  for (let n = 1; n <= TENTATIVAS_DE_NOME; n++) {
    const sufixo = n === 1 ? "" : ` (${n})`;
    const nome = arquivo.nome.slice(0, 100 - sufixo.length) + sufixo;
    const resultado = await criarModelo({ nome, versao: null, documento });
    if (resultado.ok) return { ok: true, id: resultado.registro!.id, nome, semImagem };
    // Só o nome repetido vale outra tentativa.
    if (!resultado.campos?.nome) return { ok: false, erro: resultado.erro ?? "Não foi possível importar o modelo." };
  }
  return { ok: false, erro: "Já há muitos modelos com esse nome. Renomeie um deles e importe de novo." };
}
