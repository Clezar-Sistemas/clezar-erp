import { useEffect, useRef, useState, type DragEvent } from "react";
import { Button } from "@/shared/ui/button";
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
  tornarImagemPrincipal,
  type ImagemDoProduto,
} from "./api";

/** Quantas fotos cada produto tem: uma principal e 4 extras (ADR 0008). */
export const MAXIMO_DE_FOTOS = 5;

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

  return {
    fotos,
    ocupado,
    cheio: fotos.length >= MAXIMO_DE_FOTOS,
    adicionar,
    remover,
    tornarPrincipal,
  };
}

/** A foto principal em "Dados do produto": só mostra (quem edita é a parte "Fotos"). Soltar uma imagem aqui também a adiciona. */
export function FotoPrincipalDoProduto({ fotos }: { fotos: FotosDoProduto }) {
  const somenteLeitura = useSomenteLeitura();
  const principal = fotos.fotos[0];
  return (
    <figure
      className="flex h-full min-h-48 flex-col gap-1.5"
      onDragOver={(e) => !somenteLeitura && !fotos.cheio && e.preventDefault()}
      onDrop={(e) => {
        if (somenteLeitura || fotos.cheio) return;
        e.preventDefault();
        void fotos.adicionar(imagensDoArraste(e));
      }}
    >
      <div className="flex flex-1 items-center justify-center overflow-hidden rounded-padrao border border-borda bg-fundo-suave">
        {principal ? (
          <img
            src={principal.url}
            alt="Foto principal do produto"
            className="size-full object-contain"
          />
        ) : (
          <IconeImagemMais className="size-8 text-suave" />
        )}
      </div>
      <figcaption className="text-center text-xs text-suave">
        {principal ? "Foto principal" : "Sem foto principal"}
      </figcaption>
    </figure>
  );
}

/**
 * As fotos do produto: uma visualização grande em cima e, embaixo, cinco espaços (a principal e 4 extras). Clicar num espaço
 * mostra aquela foto em tamanho grande, e as ações (adicionar, tornar principal, remover) agem sobre a que está à vista. Para
 * adicionar, também dá para clicar no primeiro espaço vazio ou arrastar imagens para cá.
 */
export function ImagensDoProduto({ fotos }: { fotos: FotosDoProduto }) {
  const somenteLeitura = useSomenteLeitura();
  const entrada = useRef<HTMLInputElement>(null);
  const [escolhida, setEscolhida] = useState<string | null>(null);
  // Quantos arrastes entraram e ainda não saíram (entrar nos filhos dispara "dragleave" no pai).
  const [arrastando, setArrastando] = useState(0);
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
        "mx-auto flex w-full max-w-3xl flex-col gap-3 rounded-padrao",
        arrastando > 0 &&
          "outline-2 outline-offset-4 outline-dashed outline-primaria",
      )}
      onDragEnter={(e) => {
        if (!somenteLeitura && e.dataTransfer.types.includes("Files"))
          setArrastando((n) => n + 1);
      }}
      onDragLeave={() => setArrastando((n) => Math.max(0, n - 1))}
      onDragOver={(e) => !somenteLeitura && !fotos.cheio && e.preventDefault()}
      onDrop={(e) => {
        setArrastando(0);
        if (somenteLeitura || fotos.cheio) return;
        e.preventDefault();
        void adicionar(imagensDoArraste(e));
      }}
    >
      {/* A foto grande e, ao lado, os cinco espaços em coluna (da altura da foto) e os botões. */}
      <div className="flex gap-3">
        <div className="flex aspect-square min-w-0 flex-1 items-center justify-center overflow-hidden rounded-padrao border border-borda bg-fundo-suave">
          {atual ? (
            <img
              src={atual.url}
              alt={
                ehPrincipal ? "Foto principal em destaque" : "Foto em destaque"
              }
              className="size-full object-contain"
            />
          ) : (
            <p className="px-4 text-center text-sm text-suave">
              {somenteLeitura
                ? "Sem fotos."
                : "Nenhuma foto ainda. Clique em Adicionar foto ou arraste as imagens para cá."}
            </p>
          )}
        </div>

        <ul
          className="grid w-20 shrink-0 grid-rows-5 gap-1.5"
          aria-label="Miniaturas"
        >
          {Array.from({ length: MAXIMO_DE_FOTOS }, (_, i) => {
            const foto = lista[i];
            if (!foto) {
              // O primeiro espaço vazio também adiciona (clicar nele abre a escolha de arquivos).
              const adiciona = i === lista.length && !somenteLeitura;
              return (
                <li key={`vazio-${i}`} className="min-h-0">
                  <button
                    type="button"
                    aria-label={
                      adiciona ? "Espaço para uma nova foto" : undefined
                    }
                    aria-hidden={adiciona ? undefined : true}
                    tabIndex={adiciona ? 0 : -1}
                    disabled={!adiciona || fotos.ocupado}
                    onClick={() => entrada.current?.click()}
                    className={cn(
                      "flex size-full items-center justify-center rounded-padrao border border-dashed border-borda text-suave",
                      adiciona &&
                        "cursor-pointer hover:border-borda-forte hover:text-texto disabled:cursor-wait",
                    )}
                  >
                    {adiciona && <IconeImagemMais className="size-5" />}
                  </button>
                </li>
              );
            }
            return (
              <li key={foto.id} className="min-h-0">
                <button
                  type="button"
                  aria-label={
                    i === 0 ? "Ver a foto principal" : `Ver a foto ${i + 1}`
                  }
                  aria-pressed={foto.id === atual?.id}
                  onClick={() => setEscolhida(foto.id)}
                  className={cn(
                    "relative block size-full cursor-pointer overflow-hidden rounded-padrao border bg-fundo-suave",
                    foto.id === atual?.id
                      ? "border-primaria ring-1 ring-primaria"
                      : "border-borda hover:border-borda-forte",
                  )}
                >
                  <img
                    src={foto.url}
                    alt=""
                    className="size-full object-cover"
                  />
                  {i === 0 && (
                    <span className="absolute inset-x-0 bottom-0 bg-primaria/85 text-center text-[0.6rem] font-medium leading-4 text-primaria-texto">
                      Principal
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
        {!somenteLeitura && (
          <div className="flex w-40 shrink-0 flex-col gap-2">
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
            <Button
              type="button"
              variante="contorno"
              motivoDesabilitado={
                fotos.ocupado
                  ? "Aguarde..."
                  : fotos.cheio
                    ? `Máximo de ${MAXIMO_DE_FOTOS} fotos.`
                    : undefined
              }
              onClick={() => entrada.current?.click()}
            >
              <IconeImagemMais />
              {fotos.ocupado ? "Enviando..." : "Adicionar foto"}
            </Button>
            {/* A principal fica com a estrela marcada (e não some): mostra qual é, e só as outras podem ser promovidas. */}
            {atual && (
              <Button
                type="button"
                variante={ehPrincipal ? "primaria" : "fantasma"}
                className="w-full justify-start gap-2 [&_svg]:size-4"
                aria-pressed={ehPrincipal}
                motivoDesabilitado={fotos.ocupado ? "Aguarde..." : undefined}
                onClick={() =>
                  !ehPrincipal && void fotos.tornarPrincipal(atual)
                }
              >
                <IconeEstrela cheia={ehPrincipal} />
                {ehPrincipal ? "Principal" : "Tornar principal"}
              </Button>
            )}
            {atual && (
              <Button
                type="button"
                variante="fantasma"
                className="w-full justify-start gap-2 [&_svg]:size-4"
                motivoDesabilitado={fotos.ocupado ? "Aguarde..." : undefined}
                onClick={() => void fotos.remover(atual)}
              >
                <IconeLixeira />
                Remover
              </Button>
            )}
          </div>
        )}
      </div>

      <p className="text-xs text-suave">
        {lista.length} de {MAXIMO_DE_FOTOS} fotos
      </p>

    </section>
  );
}
