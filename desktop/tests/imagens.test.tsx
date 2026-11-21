// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SomenteLeituraProvider } from "@/shared/form/contexto";
import { ToastProvider } from "@/shared/ui/Toasts";
import type { ImagemDoProduto, ProdutoCompleto } from "@/features/estoque/produtos/api";

const api = vi.hoisted(() => ({ adicionarImagem: vi.fn(), removerImagem: vi.fn(), tornarImagemPrincipal: vi.fn() }));
const imagem = vi.hoisted(() => ({ reduzirFoto: vi.fn(), paraBase64: vi.fn(), medidasReduzidas: vi.fn() }));

vi.mock("@/features/estoque/produtos/api", () => api);
vi.mock("@/shared/lib/imagem", async (original) => ({ ...(await original<typeof import("@/shared/lib/imagem")>()), reduzirFoto: imagem.reduzirFoto, paraBase64: imagem.paraBase64 }));

const { FotoPrincipalDoProduto, ImagensDoProduto, useFotosDoProduto } = await import("@/features/estoque/produtos/ImagensDoProduto");
const { medidasReduzidas } = await import("@/shared/lib/imagem");

const foto = (id: string): ImagemDoProduto => ({ id, url: `https://fotos.exemplo/${id}.jpg`, principal: false });
const arquivo = (nome = "foto.jpg", tipo = "image/jpeg") => new File([new Uint8Array([1, 2, 3])], nome, { type: tipo });
const comImagens = (imagens: ImagemDoProduto[]) => ({ imagens }) as ProdutoCompleto;

/** As duas partes que compartilham as fotos no formulário: a principal em "Dados" e a grade de fotos. */
function Painel({ produtoId, imagens, pendentes }: { produtoId?: string; imagens: ImagemDoProduto[]; pendentes: { current: Blob[] } }) {
  const fotos = useFotosDoProduto(produtoId, imagens, pendentes);
  return (
    <>
      <FotoPrincipalDoProduto fotos={fotos} />
      <ImagensDoProduto fotos={fotos} />
    </>
  );
}

function abrir(props: { produtoId?: string; imagens?: ImagemDoProduto[]; somenteLeitura?: boolean } = {}) {
  const pendentes = { current: [] as Blob[] };
  render(
    <ToastProvider>
      <SomenteLeituraProvider value={props.somenteLeitura ?? false}>
        <Painel produtoId={props.produtoId} imagens={props.imagens ?? []} pendentes={pendentes} />
      </SomenteLeituraProvider>
    </ToastProvider>,
  );
  return { pendentes };
}

beforeEach(() => {
  for (const f of [...Object.values(api), ...Object.values(imagem)]) f.mockReset();
  imagem.reduzirFoto.mockImplementation(async () => new Blob(["reduzida"], { type: "image/jpeg" }));
  imagem.paraBase64.mockResolvedValue("QUJD");
  let n = 0;
  URL.createObjectURL = vi.fn(() => `blob:previa-${++n}`);
  URL.revokeObjectURL = vi.fn();
});

describe("medidas da foto reduzida", () => {
  it("o maior lado vira 1600 mantendo a proporção; foto pequena não é ampliada", () => {
    expect(medidasReduzidas(4000, 3000)).toEqual({ largura: 1600, altura: 1200 });
    expect(medidasReduzidas(3000, 4000)).toEqual({ largura: 1200, altura: 1600 });
    expect(medidasReduzidas(800, 600)).toEqual({ largura: 800, altura: 600 });
    expect(medidasReduzidas(10000, 1)).toEqual({ largura: 1600, altura: 1 });
  });
});

describe("fotos do produto em cadastro", () => {
  it("começa sem fotos; ao escolher, a principal aparece nos dois lugares e o arquivo espera para ser enviado", async () => {
    const { pendentes } = abrir();
    expect(screen.getByText("Sem foto principal")).toBeInTheDocument();
    expect(screen.getByText(/0 de 5/)).toBeInTheDocument();

    await userEvent.upload(screen.getByLabelText("Escolher fotos"), [arquivo("a.jpg"), arquivo("b.jpg")]);

    expect(await screen.findByText(/2 de 5/)).toBeInTheDocument();
    // Em "Dados do produto" e no primeiro espaço da grade.
    expect(screen.getByAltText("Foto principal do produto")).toHaveAttribute("src", "blob:previa-1");
    expect(screen.getByAltText("Foto principal em destaque")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ver a foto 2" })).toBeInTheDocument();
    expect(pendentes.current).toHaveLength(2);
    expect(api.adicionarImagem).not.toHaveBeenCalled();
  });

  it("definir principal e remover mexem na lista de espera, na ordem certa", async () => {
    const { pendentes } = abrir();
    await userEvent.upload(screen.getByLabelText("Escolher fotos"), [arquivo("a.jpg"), arquivo("b.jpg")]);
    await screen.findByText(/2 de 5/);
    const [a, b] = pendentes.current;

    await userEvent.click(screen.getByRole("button", { name: "Ver a foto 2" }));
    expect(screen.getByAltText("Foto em destaque")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Tornar principal" }));
    expect(pendentes.current).toEqual([b, a]);
    expect(screen.getByAltText("Foto principal do produto")).toHaveAttribute("src", "blob:previa-2");

    await userEvent.click(screen.getByRole("button", { name: "Remover" }));
    expect(pendentes.current).toEqual([a]);
    expect(screen.getByText(/1 de 5/)).toBeInTheDocument();
    expect(URL.revokeObjectURL).toHaveBeenCalled();
  });

  it("no máximo 5 fotos: as que sobram ficam de fora e o espaço de adicionar some", async () => {
    abrir();
    await userEvent.upload(screen.getByLabelText("Escolher fotos"), Array.from({ length: 7 }, (_, i) => arquivo(`${i}.jpg`)));

    expect(await screen.findByText(/5 de 5/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Adicionar foto" })).toHaveAttribute("aria-disabled", "true");
    expect(screen.queryByRole("button", { name: "Espaço para uma nova foto" })).not.toBeInTheDocument();
  });

  it("arquivo que não abre como imagem dá aviso e não entra", async () => {
    imagem.reduzirFoto.mockRejectedValue(new Error("x"));
    abrir();

    await userEvent.upload(screen.getByLabelText("Escolher fotos"), [arquivo("quebrada.jpg")]);

    expect(await screen.findByRole("alert")).toHaveTextContent('Não foi possível abrir "quebrada.jpg"');
    expect(screen.getByText(/0 de 5/)).toBeInTheDocument();
  });
});

describe("arrastar e soltar", () => {
  const soltar = (alvo: Element, arquivos: File[]) => fireEvent.drop(alvo, { dataTransfer: { files: arquivos, types: ["Files"] } });

  it("soltar imagens na grade de fotos as adiciona; o que não é imagem é ignorado", async () => {
    const { pendentes } = abrir();

    soltar(screen.getByRole("region", { name: "Fotos do produto" }), [arquivo("a.png", "image/png"), arquivo("nota.pdf", "application/pdf")]);

    await waitFor(() => expect(pendentes.current).toHaveLength(1));
    expect(imagem.reduzirFoto).toHaveBeenCalledOnce();
  });

  it("soltar na foto principal, em Dados do produto, também adiciona", async () => {
    const { pendentes } = abrir();

    soltar(screen.getByText("Sem foto principal").closest("figure")!, [arquivo()]);

    await waitFor(() => expect(pendentes.current).toHaveLength(1));
  });

  it("na consulta soltar não faz nada", () => {
    abrir({ produtoId: "p1", imagens: [foto("i1")], somenteLeitura: true });

    soltar(screen.getByRole("region", { name: "Fotos do produto" }), [arquivo()]);

    expect(imagem.reduzirFoto).not.toHaveBeenCalled();
  });
});

describe("fotos do produto já cadastrado", () => {
  it("mostra as fotos que ele tem, com a primeira como principal", async () => {
    abrir({ produtoId: "p1", imagens: [foto("i1"), foto("i2")] });

    expect(screen.getByAltText("Foto principal do produto")).toHaveAttribute("src", "https://fotos.exemplo/i1.jpg");
    expect(screen.getByAltText("Foto principal em destaque")).toHaveAttribute("src", "https://fotos.exemplo/i1.jpg");
    // A principal fica com o botão marcado (estrela cheia) em vez de sumir, e clicar nele não grava nada.
    const botao = screen.getByRole("button", { name: "Principal" });
    expect(botao).toHaveAttribute("aria-pressed", "true");
    expect(botao.querySelector("svg")).toHaveAttribute("fill", "currentColor");
    await userEvent.click(botao);
    expect(api.tornarImagemPrincipal).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Tornar principal" })).not.toBeInTheDocument();
    expect(screen.getByText(/2 de 5/)).toBeInTheDocument();
  });

  it("adicionar envia a foto reduzida em base64 e passa a mostrar a lista nova", async () => {
    api.adicionarImagem.mockResolvedValue({ produto: comImagens([foto("i1"), foto("i2")]) });
    abrir({ produtoId: "p1", imagens: [foto("i1")] });

    await userEvent.upload(screen.getByLabelText("Escolher fotos"), [arquivo()]);

    await waitFor(() => expect(api.adicionarImagem).toHaveBeenCalledWith("p1", "QUJD"));
    expect(await screen.findByText(/2 de 5/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ver a foto 2" })).toBeInTheDocument();
  });

  it("o servidor recusando mostra o motivo e não muda a lista", async () => {
    api.adicionarImagem.mockResolvedValue({ erro: "O produto já tem 5 fotos: uma principal e 4 extras." });
    abrir({ produtoId: "p1", imagens: [foto("i1")] });

    await userEvent.upload(screen.getByLabelText("Escolher fotos"), [arquivo()]);

    expect(await screen.findByRole("alert")).toHaveTextContent("já tem 5 fotos");
    expect(screen.getByText(/1 de 5/)).toBeInTheDocument();
  });

  it("definir principal e remover gravam na hora", async () => {
    api.tornarImagemPrincipal.mockResolvedValue(comImagens([foto("i2"), foto("i1")]));
    api.removerImagem.mockResolvedValue(comImagens([foto("i1")]));
    abrir({ produtoId: "p1", imagens: [foto("i1"), foto("i2")] });

    await userEvent.click(screen.getByRole("button", { name: "Ver a foto 2" }));
    await userEvent.click(screen.getByRole("button", { name: "Tornar principal" }));
    await waitFor(() => expect(api.tornarImagemPrincipal).toHaveBeenCalledWith("p1", "i2"));
    expect(await screen.findByAltText("Foto principal do produto")).toHaveAttribute("src", "https://fotos.exemplo/i2.jpg");

    await userEvent.click(screen.getByRole("button", { name: "Remover" }));
    await waitFor(() => expect(api.removerImagem).toHaveBeenCalledWith("p1", "i2"));
  });

  it("na consulta só mostra: sem adicionar, trocar nem remover", () => {
    abrir({ produtoId: "p1", imagens: [foto("i1")], somenteLeitura: true });

    expect(screen.getByAltText("Foto principal do produto")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Adicionar foto" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Remover" })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Escolher fotos")).not.toBeInTheDocument();
  });
});
