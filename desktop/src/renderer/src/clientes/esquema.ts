import { z } from "zod";
import { cepValido, cpfOuCnpjValido, formatarCep, formatarDocumento, formatarTelefone, telefoneValido, UFS } from "@/lib/documentos";
import type { ClienteCompleto, ValoresDoCliente } from "./api";

const opcional = (texto: string, valido: (t: string) => boolean) => texto.trim() === "" || valido(texto);

export const esquemaDoCliente = z
  .object({
    nome: z.string().trim().min(2, "Informe o nome (mínimo 2 letras).").max(200, "Nome muito longo."),
    tipoDePreco: z.enum(["Varejo", "Atacado"]),
    ehRevendedora: z.boolean(),
    documento: z.string().refine((t) => opcional(t, cpfOuCnpjValido), "CPF ou CNPJ inválido."),
    telefone: z.string().refine((t) => opcional(t, telefoneValido), "Telefone inválido. Informe o DDD e o número."),
    email: z.string().max(200, "E-mail muito longo.").refine((t) => opcional(t, (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)), "E-mail inválido."),
    cep: z.string().refine((t) => opcional(t, cepValido), "CEP inválido."),
    logradouro: z.string().max(200, "Máximo de 200 caracteres."),
    numero: z.string().max(20, "Máximo de 20 caracteres."),
    complemento: z.string().max(100, "Máximo de 100 caracteres."),
    bairro: z.string().max(100, "Máximo de 100 caracteres."),
    cidade: z.string().max(100, "Máximo de 100 caracteres."),
    uf: z.string().refine((t) => t === "" || (UFS as readonly string[]).includes(t), "UF inválida."),
    latitude: z.string().refine((t) => t === "" || (Number.isFinite(Number(t)) && Math.abs(Number(t)) <= 90), "Latitude inválida."),
    longitude: z.string().refine((t) => t === "" || (Number.isFinite(Number(t)) && Math.abs(Number(t)) <= 180), "Longitude inválida."),
    observacao: z.string().max(1000, "Máximo de 1000 caracteres."),
  })
  .refine((v) => !v.ehRevendedora || v.tipoDePreco === "Atacado", { path: ["tipoDePreco"], message: "Revendedora usa preço de atacado." });

export const VALORES_EM_BRANCO: ValoresDoCliente = {
  nome: "",
  tipoDePreco: "Varejo",
  ehRevendedora: false,
  documento: "",
  telefone: "",
  email: "",
  cep: "",
  logradouro: "",
  numero: "",
  complemento: "",
  bairro: "",
  cidade: "",
  uf: "",
  latitude: "",
  longitude: "",
  observacao: "",
};

/** Cadastro vindo da API (dígitos puros, null) → valores do formulário (texto mascarado, vazio). */
export function deClienteParaValores(c: ClienteCompleto): ValoresDoCliente {
  return {
    nome: c.nome,
    tipoDePreco: c.tipoDePreco,
    ehRevendedora: c.ehRevendedora,
    documento: formatarDocumento(c.documento),
    telefone: formatarTelefone(c.telefone ?? ""),
    email: c.email ?? "",
    cep: formatarCep(c.cep ?? ""),
    logradouro: c.logradouro ?? "",
    numero: c.numero ?? "",
    complemento: c.complemento ?? "",
    bairro: c.bairro ?? "",
    cidade: c.cidade ?? "",
    uf: c.uf ?? "",
    latitude: c.latitude == null ? "" : String(c.latitude),
    longitude: c.longitude == null ? "" : String(c.longitude),
    observacao: c.observacao ?? "",
  };
}
