import { useEffect, useRef, useState, type DragEvent, type ReactNode } from "react";
import { useNotificar } from "@/shared/ui/Toasts";
import {
  IconeEstrela,
  IconeImagemMais,
  IconeLixeira,
} from "@/shared/ui/icones";
import { useSomenteLeitura } from "@/shared/form/contexto";
import { paraBase64, reduzirFoto } from "@/shared/lib/imagem";
import { cn } from "@/shared/lib/utils";
import {
  adicionarImagem,
  removerImagem,
  reordenarImagens,
  tornarImagemPrincipal,
  type ImagemDoProduto,
} from "./api";

/** Quantas fotos cada produto tem: uma principal e 9 extras (ADR 0008). */
export const MAXIMO_DE_FOTOS = 10;

export interface Foto {
  id: string;
  url: string;
  /** A foto ainda não foi enviada (produto em cadastro): guarda o arquivo, já reduzido, até o produto existir. */
  arquivo?: Blob;
}

const dasImagens = (imagens: ImagemDoProduto[]): Foto[] =>
  imagens.map((i) => ({ id: i.id, url: i.url }));

/** O que arrastar traz: só os arquivos que são imagem. */
const imagensDoArraste = (e: DragEvent) =>
  Array.from(e.dataTransfer.files).filter((f) => f.type.startsWith("image/"));

export interface FotosDoProduto {
  fotos: Foto[];
  ocupado: boolean;
  cheio: boolean;
  /** Já está salvo no servidor (produto cadastrado): as ações gravam na hora. */
  adicionar(arquivos: File[]): Promise<void>;
  remover(foto: Foto): Promise<void>;
  tornarPrincipal(foto: Foto): Promise<void>;
  /** Tira a foto `deId` de onde está e a põe na posição em que `paraId` está (as outras se ajeitam). */
  mover(deId: string, paraId: string): Promise<void>;
}

/**
 * As fotos do produto, compartilhadas entre quem as mostra (a principal em "Dados do produto" e a grade de fotos). No produto já
 * cadastrado, adicionar, remover e trocar a principal gravam na hora (não dependem de "Salvar"). No cadastro novo, as fotos
 * escolhidas esperam em `pendentes` e sobem junto com o salvar. Cada foto é reduzida (até 1600 px, JPEG) antes de enviar.
 */
export function useFotosDoProduto(
  produtoId: string | undefined,
  imagens: ImagemDoProduto[],
  pendentes: { current: Blob[] },
): FotosDoProduto {
  const [fotos, setFotos] = useState<Foto[]>(() => dasImagens(imagens));
  const [ocupado, setOcupado] = useState(false);
  const notificar = useNotificar();
  // As recusas (foto grande demais, falha ao enviar...) saem como toast.
  const setErro = (mensagem: string | null) => {
    if (mensagem) notificar({ tipo: "erro", texto: mensagem });
  };

  // As prévias do cadastro novo são endereços temporários do navegador: soltam-se ao sair.
  const fotosRef = useRef(fotos);
  fotosRef.current = fotos;
  useEffect(
    () => () =>
      fotosRef.current.forEach((f) => f.arquivo && URL.revokeObjectURL(f.url)),
    [],
  );

  function mudar(proximas: Foto[]) {
    setFotos(proximas);
    pendentes.current = proximas.flatMap((f) => (f.arquivo ? [f.arquivo] : []));
  }

  async function adicionar(arquivos: File[]) {
    if (arquivos.length === 0) return;
    setErro(null);
    setOcupado(true);
    try {
      let lista = fotos;
      for (const arquivo of arquivos.slice(0, MAXIMO_DE_FOTOS - fotos.length)) {
        let reduzida: Blob;
        try {
          reduzida = await reduzirFoto(arquivo);
        } catch {
          setErro(
            `Não foi possível abrir "${arquivo.name}". Use uma foto JPEG, PNG ou WebP.`,
          );
          continue;
        }
        if (produtoId) {
          const { produto, erro: motivo } = await adicionarImagem(
            produtoId,
            await paraBase64(reduzida),
          );
          if (!produto) {
            setErro(motivo ?? "Não foi possível enviar a foto.");
            break;
          }
          lista = dasImagens(produto.imagens);
        } else {
          lista = [
            ...lista,
            {
              id: crypto.randomUUID(),
              url: URL.createObjectURL(reduzida),
              arquivo: reduzida,
            },
          ];
        }
      }
      mudar(lista);
    } finally {
      setOcupado(false);
    }
  }

  async function remover(foto: Foto) {
    setErro(null);
    if (!foto.arquivo && produtoId) {
      setOcupado(true);
      const produto = await removerImagem(produtoId, foto.id);
      setOcupado(false);
      if (!produto) return setErro("Não foi possível remover a foto.");
      mudar(dasImagens(produto.imagens));
    } else {
      URL.revokeObjectURL(foto.url);
      mudar(fotos.filter((f) => f.id !== foto.id));
    }
  }

  async function tornarPrincipal(foto: Foto) {
    setErro(null);
    if (!foto.arquivo && produtoId) {
      setOcupado(true);
      const produto = await tornarImagemPrincipal(produtoId, foto.id);
      setOcupado(false);
      if (!produto) return setErro("Não foi possível trocar a foto principal.");
      mudar(dasImagens(produto.imagens));
    } else {
      mudar([foto, ...fotos.filter((f) => f.id !== foto.id)]);
    }
  }

  async function mover(deId: string, paraId: string) {
    const de = fotos.findIndex((f) => f.id === deId);
    const para = fotos.findIndex((f) => f.id === paraId);
    if (de < 0 || para < 0 || de === para) return;
    const proximas = [...fotos];
    proximas.splice(para, 0, proximas.splice(de, 1)[0]!);
    setErro(null);
    // Há fotos já salvas no servidor (produto cadastrado) e nenhuma pendente: grava a ordem na hora.
    if (produtoId && proximas.every((f) => !f.arquivo)) {
      setOcupado(true);
      const produto = await reordenarImagens(produtoId, proximas.map((f) => f.id));
      setOcupado(false);
      if (!produto) return setErro("Não foi possível mudar a ordem das fotos.");
      mudar(dasImagens(produto.imagens));
    } else {
      mudar(proximas);
    }
  }

  return {
    fotos,
    ocupado,
    cheio: fotos.length >= MAXIMO_DE_FOTOS,
    adicionar,
    remover,
    tornarPrincipal,
    mover,
  };
}

/**
 * As fotos do produto, numa coluna: uma visualização grande em cima e, embaixo, as miniaturas (a principal e até 9 extras). Clicar numa miniatura
 * mostra aquela foto em tamanho grande; a estrela (tornar principal) e a lixeira (remover) ficam no canto da foto à vista. Para
 * adicionar, clique no quadrado tracejado depois da última miniatura (ou na área vazia) ou arraste imagens para cá.
 */
export function ImagensDoProduto({ fotos }: { fotos: FotosDoProduto }) {
  const somenteLeitura = useSomenteLeitura();
  const entrada = useRef<HTMLInputElement>(null);
  const [escolhida, setEscolhida] = useState<string | null>(null);
  // Quantos arrastes entraram e ainda não saíram (entrar nos filhos dispara "dragleave" no pai).
  const [arrastando, setArrastando] = useState(0);
  // A miniatura que está sendo levada para outro lugar, e a que está por baixo dela.
  const [levando, setLevando] = useState<string | null>(null);
  const [sobre, setSobre] = useState<string | null>(null);
  const lista = fotos.fotos;
  // A que está em destaque: a clicada; se ela saiu da lista (foi removida), a primeira.
  const atual = lista.find((f) => f.id === escolhida) ?? lista[0];
  const ehPrincipal = atual !== undefined && atual.id === lista[0]?.id;

  async function adicionar(arquivos: File[]) {
    const antes = lista.length;
    await fotos.adicionar(arquivos);
    // A foto que acabou de entrar passa a ser a que se vê.
    if (arquivos.length > 0 && antes < MAXIMO_DE_FOTOS) setEscolhida(null);
  }

  return (
    <section
      aria-label="Fotos do produto"
      className={cn(
        "mx-auto flex w-full max-w-[26rem] flex-col gap-3 rounded-padrao",
        arrastando > 0 &&
          "outline-2 outline-offset-4 outline-dashed outline-primaria",
      )}
      onDragEnter={(e) => {
        if (!somenteLeitura && e.dataTransfer.types.includes("Files"))
          setArrastando((n) => n + 1);
      }}
      onDragLeave={() => setArrastando((n) => Math.max(0, n - 1))}
      onDragOver={(e) => !somenteLeitura && !fotos.cheio && levando === null && e.preventDefault()}
      onDrop={(e) => {
        setArrastando(0);
        if (somenteLeitura || fotos.cheio) return;
        e.preventDefault();
        void adicionar(imagensDoArraste(e));
      }}
    >
      <h3 className="text-sm font-medium text-suave">Fotos</h3>
      {/* A foto grande à esquerda e, à direita, os dez espaços em duas colunas de cinco. */}
      <div className="flex gap-2">
        <div className="relative flex min-h-48 min-w-0 flex-1 items-center justify-center overflow-hidden rounded-padrao border border-borda bg-fundo-suave">
          {atual ? (
            <>
              <img src={atual.url} alt={ehPrincipal ? "Foto principal em destaque" : "Foto em destaque"} className="absolute inset-0 size-full object-contain" />
              {!somenteLeitura && (
                <div className="absolute right-2 top-2 flex gap-1.5">
                  {/* A principal fica com a estrela cheia: mostra qual é, e só as outras podem ser promovidas. */}
                  <BotaoSobreAFoto
                    rotulo={ehPrincipal ? "Principal" : "Tornar principal"}
                    pressionado={ehPrincipal}
                    desabilitado={fotos.ocupado}
                    aoClicar={() => !ehPrincipal && void fotos.tornarPrincipal(atual)}
                  >
                    <IconeEstrela cheia={ehPrincipal} />
                  </BotaoSobreAFoto>
                  <BotaoSobreAFoto rotulo="Remover" perigo desabilitado={fotos.ocupado} aoClicar={() => void fotos.remover(atual)}>
                    <IconeLixeira />
                  </BotaoSobreAFoto>
                </div>
              )}
            </>
          ) : somenteLeitura ? (
            <p className="px-4 text-center text-sm text-suave">Sem fotos.</p>
          ) : (
            <button
              type="button"
              aria-label="Adicionar fotos"
              disabled={fotos.ocupado}
              onClick={() => entrada.current?.click()}
              className="flex size-full cursor-pointer flex-col items-center justify-center gap-2 px-4 text-center text-sm text-suave hover:text-texto disabled:cursor-wait"
            >
              <IconeImagemMais className="size-8" />
              Clique ou arraste as fotos para cá
            </button>
          )}
        </div>

        <ul className="grid w-32 shrink-0 grid-flow-col grid-cols-2 grid-rows-5 gap-1.5" aria-label="Miniaturas">
          {lista.map((foto, i) => (
            <li
              key={foto.id}
              className={cn("aspect-square min-w-0 rounded-padrao", foto.id === levando && "opacity-40", sobre === foto.id && levando !== foto.id && "ring-2 ring-primaria")}
              draggable={!somenteLeitura && !fotos.ocupado && lista.length > 1}
              onDragStart={(e) => {
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData("text/x-foto-do-produto", foto.id);
                setLevando(foto.id);
              }}
              onDragEnd={() => {
                setLevando(null);
                setSobre(null);
              }}
              onDragOver={(e) => {
                if (levando === null) return;
                e.preventDefault();
                setSobre(foto.id);
              }}
              onDrop={(e) => {
                if (levando === null) return;
                // É uma miniatura trocando de lugar, não arquivo chegando: o encaixe da seção não entra.
                e.preventDefault();
                e.stopPropagation();
                const de = levando;
                setLevando(null);
                setSobre(null);
                void fotos.mover(de, foto.id).then(() => setEscolhida(de));
              }}
            >
              <button
                type="button"
                aria-label={i === 0 ? "Ver a foto principal" : `Ver a foto ${i + 1}`}
                aria-pressed={foto.id === atual?.id}
                onClick={() => setEscolhida(foto.id)}
                className={cn("relative block size-full cursor-grab overflow-hidden rounded-padrao border bg-fundo-suave", foto.id === atual?.id ? "border-primaria ring-1 ring-primaria" : "border-borda hover:border-borda-forte")}
              >
                <img src={foto.url} alt="" className="size-full object-cover" />
                {i === 0 && <span className="absolute inset-x-0 bottom-0 truncate bg-primaria/85 text-center text-[0.55rem] font-medium leading-4 text-primaria-texto">Principal</span>}
              </button>
            </li>
          ))}
          {/* Os dez espaços ficam à vista: o primeiro vazio adiciona (com o ícone) e os outros esperam. */}
          {Array.from({ length: MAXIMO_DE_FOTOS - lista.length }, (_, k) => {
            const adiciona = k === 0 && !somenteLeitura;
            return (
              <li key={`vazio-${k}`} className="aspect-square min-w-0">
                <button
                  type="button"
                  aria-label={adiciona ? "Espaço para uma nova foto" : undefined}
                  aria-hidden={adiciona ? undefined : true}
                  tabIndex={adiciona ? 0 : -1}
                  title={adiciona ? (fotos.ocupado ? "Enviando..." : "Adicionar foto") : undefined}
                  disabled={!adiciona || fotos.ocupado}
                  onClick={() => entrada.current?.click()}
                  className={cn("flex size-full items-center justify-center rounded-padrao border border-dashed border-borda text-suave", adiciona ? "cursor-pointer hover:border-borda-forte hover:text-texto disabled:cursor-wait" : "opacity-50")}
                >
                  {adiciona && <IconeImagemMais className="size-5" />}
                </button>
              </li>
            );
          })}
        </ul>
        {!somenteLeitura && (
          <input
            ref={entrada}
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            tabIndex={-1}
            aria-label="Escolher fotos"
            onChange={(e) => {
              void adicionar(Array.from(e.target.files ?? [])).then(() => {
                if (entrada.current) entrada.current.value = "";
              });
            }}
          />
        )}
      </div>

      <p className="text-xs text-suave">
        {lista.length} de {MAXIMO_DE_FOTOS} fotos
      </p>

    </section>
  );
}

/** Botão redondo no canto da foto grande: fundo claro para aparecer em qualquer foto. */
function BotaoSobreAFoto({ rotulo, children, aoClicar, desabilitado, pressionado, perigo }: { rotulo: string; children: ReactNode; aoClicar: () => void; desabilitado?: boolean; pressionado?: boolean; perigo?: boolean }) {
  return (
    <button
      type="button"
      aria-label={rotulo}
      title={rotulo}
      aria-pressed={pressionado}
      disabled={desabilitado}
      onClick={aoClicar}
      className={cn(
        "flex size-9 cursor-pointer items-center justify-center rounded-full bg-cartao/90 shadow-sm backdrop-blur-sm transition-colors hover:bg-cartao disabled:cursor-wait disabled:opacity-60 [&_svg]:size-4.5",
        pressionado ? "text-primaria" : perigo ? "text-suave hover:text-perigo" : "text-suave hover:text-texto",
      )}
    >
      {children}
    </button>
  );
}
