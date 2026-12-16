import { clienteApi } from "@/shared/lib/api";
import { lerConfig, type Espelho, type TipoDeDocumento } from "./espelho";

type CorpoDeErro = { title?: string; errors?: Record<string, string[]> } | undefined;

const mensagem = (erro: unknown, padrao: string) => {
  const corpo = erro as CorpoDeErro;
  return Object.values(corpo?.errors ?? {}).flat()[0] ?? corpo?.title ?? padrao;
};

export async function carregarEspelhos(tipo: TipoDeDocumento): Promise<Espelho[]> {
  const { data } = await clienteApi().GET("/api/impressao/espelhos-de-impressao", { params: { query: { pagina: 1, tamanho: 100, filtro: [`tipo:${tipo}`, "ativo:true"] } } });
  if (!data) throw new Error("Não foi possível carregar os espelhos.");
  return data.itens.map((e) => ({ id: e.id, nome: e.nome, padrao: e.padrao, versao: Number(e.versao), config: lerConfig(e.configuracao) }));
}

/** Sem `id`, cria; com ele, atualiza a versão lida. */
export async function salvarEspelho(tipo: TipoDeDocumento, espelho: Espelho): Promise<{ ok: true; id: string } | { ok: false; erro: string }> {
  const body = { nome: espelho.nome, versao: espelho.id ? espelho.versao : null, tipo, padrao: espelho.padrao, configuracao: JSON.stringify(espelho.config) };
  const { data, error } = espelho.id
    ? await clienteApi().PUT("/api/impressao/espelhos-de-impressao/{id}", { params: { path: { id: espelho.id } }, body })
    : await clienteApi().POST("/api/impressao/espelhos-de-impressao", { body, headers: { "Idempotency-Key": crypto.randomUUID() } });
  return data ? { ok: true, id: data.id } : { ok: false, erro: mensagem(error, "Não foi possível salvar o espelho.") };
}

export async function excluirEspelho(id: string): Promise<boolean> {
  const { response } = await clienteApi().POST("/api/impressao/espelhos-de-impressao/{id}/desativar", { params: { path: { id } } });
  return response.ok;
}
