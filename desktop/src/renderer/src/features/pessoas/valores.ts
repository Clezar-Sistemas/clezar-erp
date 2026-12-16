/**
 * O formulário comum das pessoas (cliente, revendedor, fornecedor): os valores como texto, a validação, a conversão
 * de ida (API → formulário) e de volta (formulário → pedido). Não depende de nenhum cadastro específico.
 */
import { z } from "zod";
import { cepValido, cpfOuCnpjValido, formatarCep, formatarDocumento, formatarTelefone, soDigitos, telefoneValido, UFS } from "@/shared/lib/documentos";
import { imagemDoPedido } from "@/shared/form/CampoDeImagem";
import type { PedidoDePessoa, PessoaCompleta } from "./cadastro";

/** Comissão digitada ("12,5"): de 0 a 100, até 2 casas. */
const comissaoValida = (t: string) => {
  const n = Number(t.trim().replace(",", "."));
  return Number.isFinite(n) && n >= 0 && n <= 100 && Math.round(n * 100) / 100 === n;
};

const opcional = (texto: string, valido: (t: string) => boolean) => texto.trim() === "" || valido(texto);

export const esquemaDePessoa = z.object({
    nome: z.string().trim().min(2, "Informe o nome (mínimo 2 letras).").max(200, "Nome muito longo."),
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
    // Só o cliente usa: o endereço da foto, um "data:" quando se escolheu outra, ou vazio.
    foto: z.string(),
    // Só o revendedor usa (a comissão que a ficha nova já traz); nos outros cadastros fica em branco.
    comissaoPadrao: z.string().refine((t) => t.trim() === "" || comissaoValida(t), "A comissão vai de 0 a 100%, com até 2 casas."),
});

export const VALORES_EM_BRANCO: ValoresDePessoa = {
  nome: "",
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
  comissaoPadrao: "",
  foto: "",
};

/** Cadastro vindo da API (dígitos puros, null) → valores do formulário (texto mascarado, vazio). */
export function dePessoaParaValores(c: PessoaCompleta): ValoresDePessoa {
  return {
    nome: c.nome,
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
    foto: c.fotoUrl ?? "",
    comissaoPadrao: (() => {
      const padrao = (c as { comissaoPadrao?: number | null }).comissaoPadrao;
      return padrao == null ? "" : String(padrao).replace(".", ",");
    })(),
  };
}

/** Valores do formulário (texto) → pedido da API: vazio vira null e documento, telefone e CEP vão só com dígitos. */
export function paraPedido(v: ValoresDePessoa, versao: number | string | null, comComissaoPadrao = false, comFoto = false): PedidoDePessoa {
  const texto = (t: string) => (t.trim() === "" ? null : t.trim());
  const digitos = (t: string) => (soDigitos(t) === "" ? null : soDigitos(t));
  const numero = (t: string) => (t.trim() !== "" && Number.isFinite(Number(t)) ? Number(t) : null);
  return {
    nome: v.nome.trim(),
    documento: digitos(v.documento),
    telefone: digitos(v.telefone),
    email: texto(v.email),
    cep: digitos(v.cep),
    logradouro: texto(v.logradouro),
    numero: texto(v.numero),
    complemento: texto(v.complemento),
    bairro: texto(v.bairro),
    cidade: texto(v.cidade),
    uf: texto(v.uf),
    latitude: numero(v.latitude),
    longitude: numero(v.longitude),
    observacao: texto(v.observacao),
    versao,
    ...(comFoto ? { foto: imagemDoPedido(v.foto) } : {}),
    // Só o revendedor manda a comissão padrão (vazio = sem padrão).
    ...(comComissaoPadrao ? { comissaoPadrao: v.comissaoPadrao.trim() === "" ? null : Number(v.comissaoPadrao.trim().replace(",", ".")) } : {}),
  };
}

export interface ValoresDePessoa {
  nome: string;
  documento: string;
  telefone: string;
  email: string;
  cep: string;
  logradouro: string;
  numero: string;
  complemento: string;
  bairro: string;
  cidade: string;
  uf: string;
  /** Posição no mapa, como texto ("" = sem localização); vai para a API como número. */
  latitude: string;
  longitude: string;
  observacao: string;
  /** Só do revendedor, como texto ("" = sem padrão). */
  comissaoPadrao: string;
  /** Só do cliente. */
  foto: string;
}
