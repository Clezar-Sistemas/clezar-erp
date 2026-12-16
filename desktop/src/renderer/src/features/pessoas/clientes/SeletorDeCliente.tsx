import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { useAtalho } from "@/app/atalhos";
import { useNotificar } from "@/shared/ui/Toasts";
import { Button } from "@/shared/ui/button";
import { Input, Label } from "@/shared/ui/campos";
import { IconeFechar } from "@/shared/ui/icones";
import { Gaveta } from "@/shared/ui/Gaveta";
import { clienteApi } from "@/shared/lib/api";
import { formatarDocumento, formatarTelefone, mascararTelefone, soDigitos, telefoneValido } from "@/shared/lib/documentos";
import { cn } from "@/shared/lib/utils";
import { paraPedido, VALORES_EM_BRANCO } from "@/features/pessoas/valores";
import { criarCliente, type ClienteCompleto, type ClienteResumo } from "./api";
import { DicaDeAjuda } from "@/shared/ui/DicaDeAjuda";

type Buscar = (termo: string, sinal: AbortSignal) => Promise<ClienteResumo[]>;
type Criar = typeof criarCliente;

/** Busca do PDV: só clientes ativos, os 8 primeiros por nome. */
const buscarNaApi: Buscar = async (termo) => {
  const { data, response } = await clienteApi().GET("/api/vendas/clientes", {
    params: { query: { busca: termo.trim() || undefined, filtro: ["ativo:true"], tamanho: 8, ordenar: "nome:asc", pagina: 1 } },
  });
  if (!data) throw new Error(`Falha ${response.status}`);
  return data.itens;
};

function resumoDe(c: ClienteCompleto): ClienteResumo {
  return { id: c.id, nome: c.nome, documento: c.documento, telefone: c.telefone, cidade: c.cidade, uf: c.uf, ativo: c.ativo };
}

interface Props {
  rotulo?: string;
  /** Explicação que vira um "i" ao lado do rótulo. */
  ajuda?: string;
  /** Ícone dentro do campo, à esquerda (telas de lançamento). */
  icone?: ReactNode;
  /** Como se chama quem é procurado, nos textos da lista ("cliente", "revendedor"). */
  nome?: string;
  valor: ClienteResumo | null;
  aoEscolher: (cliente: ClienteResumo | null) => void;
  /** Oferece “Cadastrar …” quando a busca não acha ninguém. */
  permitirCadastro?: boolean;
  autoFoco?: boolean;
  atrasoMs?: number;
  /** Substituíveis para teste. */
  buscar?: Buscar;
  criar?: Criar;
}

/**
 * Escolha rápida de cliente para venda, ficha e encomenda: digite nome, telefone ou documento (com ou sem máscara),
 * setas escolhem, Enter confirma, Esc fecha. Se não existir, cadastra na hora e já fica selecionado.
 */
export function SeletorDeCliente({ rotulo = "Cliente", ajuda, icone, nome = "cliente", valor, aoEscolher, permitirCadastro = false, autoFoco, atrasoMs = 200, buscar = buscarNaApi, criar = criarCliente }: Props) {
  const idBase = useId();
  const idLista = `${idBase}-lista`;
  const [termo, setTermo] = useState("");
  const [aberto, setAberto] = useState(false);
  const [resultados, setResultados] = useState<ClienteResumo[]>([]);
  const [carregando, setCarregando] = useState(false);
  const [falhou, setFalhou] = useState(false);
  const [ativo, setAtivo] = useState(0);
  const [cadastrando, setCadastrando] = useState(false);
  const entrada = useRef<HTMLInputElement>(null);
  // "+" com o cursor aqui e o campo vazio abre o cadastro de novo cliente; com texto digitado, o "+" é só um caractere (telefone com +55).
  const area = useRef<HTMLDivElement>(null);
  useAtalho("novo", () => (termo === "" ? setCadastrando(true) : false), { ativo: permitirCadastro && !valor, emCampos: true, escopo: area });

  // Com cadastro permitido, a última linha da lista é sempre "Cadastrar": basta clicar no campo para ver a opção, sem digitar nada.
  const oferecerCadastro = permitirCadastro && !falhou;
  const semResultado = termo.trim() !== "" && !carregando && !falhou && resultados.length === 0;
  const opcoes = oferecerCadastro ? [...resultados, "cadastrar" as const] : resultados;
  const textoDoCadastro = termo.trim().length >= 2 ? `Cadastrar “${termo.trim()}”` : `Cadastrar novo ${nome}`;

  // Busca com pausa; resposta de uma digitação antiga nunca sobrescreve a mais nova.
  useEffect(() => {
    // Só busca depois que a pessoa começa a digitar: clicar no campo não lista ninguém.
    if (!aberto) return;
    if (termo.trim() === "") {
      setResultados([]);
      setCarregando(false);
      setFalhou(false);
      return;
    }
    const controle = new AbortController();
    setCarregando(true);
    setFalhou(false);
    const espera = setTimeout(() => {
      buscar(termo, controle.signal)
        .then((itens) => {
          if (controle.signal.aborted) return;
          setResultados(itens);
          setAtivo(0);
          setCarregando(false);
        })
        .catch(() => {
          if (controle.signal.aborted) return;
          setResultados([]);
          setFalhou(true);
          setCarregando(false);
        });
    }, termo === "" ? 0 : atrasoMs);
    return () => {
      clearTimeout(espera);
      controle.abort();
    };
  }, [termo, aberto, atrasoMs, buscar]);

  function escolher(cliente: ClienteResumo) {
    aoEscolher(cliente);
    setAberto(false);
    setTermo("");
  }

  function aoTeclar(evento: KeyboardEvent<HTMLInputElement>) {
    if (evento.key === "ArrowDown" || evento.key === "ArrowUp") {
      evento.preventDefault();
      setAberto(true);
      if (opcoes.length > 0) setAtivo((i) => (evento.key === "ArrowDown" ? (i + 1) % opcoes.length : (i - 1 + opcoes.length) % opcoes.length));
    } else if (evento.key === "Enter" && aberto) {
      evento.preventDefault();
      const opcao = opcoes[ativo];
      if (opcao === "cadastrar") setCadastrando(true);
      else if (opcao) escolher(opcao);
    } else if (evento.key === "Escape" && aberto) {
      evento.preventDefault();
      evento.stopPropagation();
      setAberto(false);
    }
  }

  // Escolhido, o campo mantém o mesmo tamanho do de busca: só o nome, e o X para trocar (telefone e documento ficam no cadastro).
  if (valor) {
    return (
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center gap-1.5">
          <span className="text-sm font-medium">{rotulo}</span>
          {ajuda && <DicaDeAjuda texto={ajuda} />}
        </div>
        <div className="flex h-[2.875rem] items-center justify-between gap-2 rounded-[0.875rem] border border-borda-campo bg-campo pl-3 pr-1">
          {icone && (
            <span aria-hidden="true" className="-mr-0.5 flex shrink-0 text-suave [&_svg]:size-[1.125rem]">
              {icone}
            </span>
          )}
          <p className="min-w-0 flex-1 truncate text-sm">{valor.nome}</p>
          <button
            type="button"
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-padrao text-suave hover:bg-realce hover:text-texto"
            onClick={() => aoEscolher(null)}
            aria-label={`Trocar ${rotulo.toLowerCase()} (${valor.nome})`}
            title="Trocar"
          >
            <IconeFechar className="size-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div ref={area} className="relative flex flex-col gap-1.5">
      <div className="flex items-center gap-1.5">
        <Label htmlFor={`${idBase}-entrada`}>{rotulo}</Label>
        {ajuda && <DicaDeAjuda texto={ajuda} />}
      </div>
      <div className={icone ? "campo-com-icone relative" : undefined}>
      {icone && (
        <span aria-hidden="true" className="icone-do-campo pointer-events-none absolute inset-y-0 left-3.5 z-[1] flex items-center [&_svg]:size-[1.125rem]">
          {icone}
        </span>
      )}
      <Input
        id={`${idBase}-entrada`}
        ref={entrada}
        role="combobox"
        aria-expanded={aberto}
        aria-controls={idLista}
        aria-autocomplete="list"
        aria-activedescendant={aberto && opcoes.length > 0 ? `${idBase}-opcao-${ativo}` : undefined}
        autoComplete="off"
        autoFocus={autoFoco}
        value={termo}
        onFocus={() => setAberto(true)}
        onBlur={() => setTimeout(() => setAberto(false), 120)}
        onChange={(e) => {
          setTermo(e.target.value);
          setAberto(true);
        }}
        onKeyDown={aoTeclar}
      />
      </div>
      {aberto && (
        <div id={idLista} role="listbox" aria-label={`Sugestões de ${rotulo.toLowerCase()}`} className="absolute top-full left-0 z-30 mt-1 flex w-full flex-col overflow-hidden rounded-padrao border border-borda bg-cartao shadow-md">
        {/* Só os resultados rolam; "Cadastrar" fica fixa embaixo, sempre à vista. */}
        <ul role="presentation" className="max-h-60 overflow-auto">
          {carregando && resultados.length === 0 && (
            <li role="status" className="px-3 py-2 text-sm text-suave">
              Buscando…
            </li>
          )}
          {falhou && (
            <li role="alert" className="px-3 py-2 text-sm text-perigo">
              Não foi possível buscar agora. Tente de novo.
            </li>
          )}
          {semResultado && (
            <li role="status" className="px-3 py-2 text-sm text-suave">
              {termo.trim() ? `Nenhum ${nome} encontrado.` : `Nenhum ${nome} cadastrado.`}
            </li>
          )}
          {resultados.map((c, i) => (
            <li
              key={c.id}
              id={`${idBase}-opcao-${i}`}
              role="option"
              aria-selected={i === ativo}
              className={cn("cursor-pointer px-3 py-2", i === ativo && "bg-realce")}
              onMouseEnter={() => setAtivo(i)}
              onMouseDown={(e) => {
                e.preventDefault();
                escolher(c);
              }}
            >
              <p className="text-sm font-medium">{c.nome}</p>
              <p className="text-xs text-suave">{descricaoDe(c)}</p>
            </li>
          ))}
        </ul>
        {oferecerCadastro && (
          <div
            id={`${idBase}-opcao-${resultados.length}`}
            role="option"
            aria-selected={ativo === resultados.length}
            className={cn("cursor-pointer border-t border-borda bg-cartao px-3 py-2 text-sm font-medium", ativo === resultados.length && "bg-realce")}
            onMouseEnter={() => setAtivo(resultados.length)}
            onMouseDown={(e) => {
              e.preventDefault();
              setCadastrando(true);
            }}
          >
            + {textoDoCadastro}
          </div>
        )}
        </div>
      )}
      <CadastroRapido
        aberto={cadastrando}
        nomeInicial={termo.trim()}
        criar={criar}
        aoFechar={() => {
          setCadastrando(false);
          entrada.current?.focus();
        }}
        aoCriar={(c) => {
          setCadastrando(false);
          escolher(c);
        }}
      />
    </div>
  );
}

function descricaoDe(c: ClienteResumo): string {
  return [c.telefone ? formatarTelefone(c.telefone) : null, c.documento ? formatarDocumento(c.documento) : null, c.cidade]
    .filter(Boolean)
    .join(" · ");
}

interface PropsDoCadastroRapido {
  aberto: boolean;
  nomeInicial: string;
  telefoneInicial?: string;
  titulo?: string;
  rotuloDoSalvar?: string;
  criar?: Criar;
  aoFechar: () => void;
  aoCriar: (c: ClienteResumo) => void;
}

/** Nome, telefone e e-mail numa gaveta, para cadastrar sem sair da tela. */
export function CadastroRapido({ aberto, nomeInicial, telefoneInicial = "", titulo = "Cadastro rápido de cliente", rotuloDoSalvar = "Cadastrar e escolher", criar = criarCliente, aoFechar, aoCriar }: PropsDoCadastroRapido) {
  const [nome, setNome] = useState(nomeInicial);
  const [telefone, setTelefone] = useState(mascararTelefone(telefoneInicial));
  const [email, setEmail] = useState("");
  const notificar = useNotificar();
  const idBase = useId();
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (aberto) {
      setNome(nomeInicial);
      setTelefone(mascararTelefone(telefoneInicial));
      setEmail("");
    }
  }, [aberto, nomeInicial, telefoneInicial]);

  async function salvar() {
    if (nome.trim().length < 2) return notificar({ tipo: "erro", texto: "Informe o nome (mínimo 2 letras)." });
    if (telefone.trim() !== "" && !telefoneValido(telefone)) return notificar({ tipo: "erro", texto: "Telefone inválido. Informe o DDD e o número." });
    if (email.trim() !== "" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return notificar({ tipo: "erro", texto: "E-mail inválido." });
    setSalvando(true);
    const resultado = await criar(paraPedido({ ...VALORES_EM_BRANCO, nome, telefone: soDigitos(telefone), email: email.trim() }, null));
    setSalvando(false);
    if (resultado.ok && resultado.cliente) aoCriar(resumoDe(resultado.cliente));
    else notificar({ tipo: "erro", texto: !resultado.ok ? (Object.values(resultado.campos ?? {})[0] ?? resultado.erro ?? "Não foi possível cadastrar.") : "Não foi possível cadastrar." });
  }

  return (
    <Gaveta aberto={aberto} aoFechar={aoFechar} titulo={titulo}>
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          // O envio não sobe para o formulário da tela de trás (a venda, por exemplo): o evento do React atravessa o portal.
          e.stopPropagation();
          void salvar();
        }}
      >
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${idBase}-nome`}>Nome</Label>
          <Input id={`${idBase}-nome`} value={nome} data-foco-inicial onChange={(e) => setNome(e.target.value)} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${idBase}-telefone`}>Telefone (opcional)</Label>
          <Input id={`${idBase}-telefone`} inputMode="numeric" value={telefone} onChange={(e) => setTelefone(mascararTelefone(e.target.value))} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${idBase}-email`}>E-mail (opcional)</Label>
          <Input id={`${idBase}-email`} type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="mt-2 flex justify-end gap-2">
          <Button type="button" variante="contorno" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button type="submit" ocupado={salvando}>
            {salvando ? "Salvando..." : rotuloDoSalvar}
          </Button>
        </div>
      </form>
    </Gaveta>
  );
}
