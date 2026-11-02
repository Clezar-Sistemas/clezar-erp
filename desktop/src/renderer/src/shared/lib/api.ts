import { criarClienteApi } from "./clienteApi";

let cliente: ReturnType<typeof criarClienteApi> | undefined;

/** Cliente tipado da API, ligado à ponte do processo principal. Criado na primeira chamada. */
export function clienteApi() {
  return (cliente ??= criarClienteApi(window.clezar.api));
}
