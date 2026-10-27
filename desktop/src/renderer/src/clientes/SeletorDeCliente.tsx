import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/campos";
import { Dialogo } from "@/components/Dialogo";
import { clienteApi } from "@/lib/api";
import { formatarDocumento, formatarTelefone, mascararTelefone, soDigitos, telefoneValido } from "@/lib/documentos";
import { cn } from "@/lib/utils";
import { criarCliente, paraPedido, type ClienteCompleto, type ClienteResumo } from "./api";
import { VALORES_EM_BRANCO } from "./esquema";

type Buscar = (termo: string, sinal: AbortSignal) => Promise<ClienteResumo[]>;
type Criar = typeof criarCliente;

/** Busca do PDV: só clientes ativos, os 8 primeiros por nome. */
const buscarNaApi: Buscar = async (termo) => {
  const { data, response } = await clienteApi().GET("/api/clientes", {
    params: { query: { busca: termo.trim() || undefined, filtro: ["ativo:true"], tamanho: 8, ordenar: "nome:asc", pagina: 1 } },
  });
  if (!data) throw new Error(`Falha ${response.status}`);
  return data.itens;
};

function resumoDe(c: ClienteCompleto): ClienteResumo {
  return { id: c.id, nome: c.nome, tipoDePreco: c.tipoDePreco, ehRevendedora: c.ehRevendedora, documento: c.documento, telefone: c.telefone, cidade: c.cidade, uf: c.uf, ativo: c.ativo };
}

interface Props {
  rotulo?: string;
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
export function SeletorDeCliente({ rotulo = "Cliente", valor, aoEscolher, permitirCadastro = false, autoFoco, atrasoMs = 200, buscar = buscarNaApi, criar = criarCliente }: Props) {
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

  const oferecerCadastro = permitirCadastro && termo.trim().length >= 2 && !carregando && !falhou && resultados.length === 0;
  const opcoes = oferecerCadastro ? ["cadastrar" as const] : resultados;

  // Busca com pausa; resposta de uma digitação antiga nunca sobrescreve a mais nova.
  useEffect(() => {
    if (!aberto) return;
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

  if (valor) {
    return (
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">{rotulo}</span>
        <div className="flex items-center justify-between gap-3 rounded-padrao border border-borda-forte bg-cartao px-3 py-2">
          <div className="min-w-0">
            <p className="truncate font-medium">{valor.nome}</p>
            <p className="truncate text-xs text-suave">{descricaoDe(valor)}</p>
          </div>
          <Button variante="fantasma" tamanho="pequeno" onClick={() => aoEscolher(null)} aria-label={`Trocar ${rotulo.toLowerCase()} (${valor.nome})`}>
            Trocar
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex flex-col gap-1.5">
      <Label htmlFor={`${idBase}-entrada`}>{rotulo}</Label>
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
        placeholder="Nome, telefone ou CPF/CNPJ"
        value={termo}
        onFocus={() => setAberto(true)}
        onBlur={() => setTimeout(() => setAberto(false), 120)}
        onChange={(e) => {
          setTermo(e.target.value);
          setAberto(true);
        }}
        onKeyDown={aoTeclar}
      />
      {aberto && (
        <ul id={idLista} role="listbox" aria-label={`Sugestões de ${rotulo.toLowerCase()}`} className="absolute top-full left-0 z-30 mt-1 max-h-72 w-full overflow-auto rounded-padrao border border-borda bg-cartao shadow-md">
          {carregando && opcoes.length === 0 && (
            <li role="status" className="px-3 py-2 text-sm text-suave">
              Buscando…
            </li>
          )}
          {falhou && (
            <li role="alert" className="px-3 py-2 text-sm text-perigo">
              Não foi possível buscar agora. Tente de novo.
            </li>
          )}
          {!carregando && !falhou && resultados.length === 0 && !oferecerCadastro && (
            <li role="status" className="px-3 py-2 text-sm text-suave">
              {termo.trim() ? "Nenhum cliente encontrado." : "Nenhum cliente cadastrado."}
            </li>
          )}
          {oferecerCadastro && (
            <li
              id={`${idBase}-opcao-0`}
              role="option"
              aria-selected
              className="cursor-pointer bg-realce px-3 py-2 text-sm"
              onMouseDown={(e) => {
                e.preventDefault();
                setCadastrando(true);
              }}
            >
              Nenhum cliente encontrado. <strong>Cadastrar “{termo.trim()}”</strong>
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
  return [c.ehRevendedora ? "Revendedora" : c.tipoDePreco === "Atacado" ? "Atacado" : null, c.telefone ? formatarTelefone(c.telefone) : null, c.documento ? formatarDocumento(c.documento) : null, c.cidade]
    .filter(Boolean)
    .join(" · ");
}

function CadastroRapido({ aberto, nomeInicial, criar, aoFechar, aoCriar }: { aberto: boolean; nomeInicial: string; criar: Criar; aoFechar: () => void; aoCriar: (c: ClienteResumo) => void }) {
  const [nome, setNome] = useState(nomeInicial);
  const [telefone, setTelefone] = useState("");
  const [revendedora, setRevendedora] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (aberto) {
      setNome(nomeInicial);
      setTelefone("");
      setRevendedora(false);
      setErro(null);
    }
  }, [aberto, nomeInicial]);

  async function salvar() {
    if (nome.trim().length < 2) return setErro("Informe o nome (mínimo 2 letras).");
    if (telefone.trim() !== "" && !telefoneValido(telefone)) return setErro("Telefone inválido. Informe o DDD e o número.");
    setSalvando(true);
    setErro(null);
    const resultado = await criar(paraPedido({ ...VALORES_EM_BRANCO, nome, telefone: soDigitos(telefone), ehRevendedora: revendedora, tipoDePreco: revendedora ? "Atacado" : "Varejo" }, null));
    setSalvando(false);
    if (resultado.ok && resultado.cliente) aoCriar(resumoDe(resultado.cliente));
    else setErro(!resultado.ok ? (Object.values(resultado.campos ?? {})[0] ?? resultado.erro ?? "Não foi possível cadastrar.") : "Não foi possível cadastrar.");
  }

  return (
    <Dialogo aberto={aberto} aoFechar={aoFechar} titulo="Cadastro rápido de cliente">
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void salvar();
        }}
      >
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="rapido-nome">Nome</Label>
          <Input id="rapido-nome" value={nome} autoFocus onChange={(e) => setNome(e.target.value)} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="rapido-telefone">Telefone (opcional)</Label>
          <Input id="rapido-telefone" inputMode="numeric" value={telefone} onChange={(e) => setTelefone(mascararTelefone(e.target.value))} />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={revendedora} onChange={(e) => setRevendedora(e.target.checked)} className="size-4" />É revendedora (preço de atacado)
        </label>
        {erro && (
          <p role="alert" className="text-sm text-perigo">
            {erro}
          </p>
        )}
        <div className="mt-2 flex justify-end gap-2">
          <Button type="button" variante="contorno" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button type="submit" motivoDesabilitado={salvando ? "Salvando..." : undefined}>
            Cadastrar e escolher
          </Button>
        </div>
      </form>
    </Dialogo>
  );
}
