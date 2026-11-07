// @vitest-environment jsdom
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/shared/ui/Toasts";

const api = vi.hoisted(() => ({ obterProduto: vi.fn() }));
vi.mock("@/features/estoque/produtos/api", () => api);

const { FotoDoProduto } = await import("@/features/estoque/produtos/FotoDoProduto");

const IMAGENS = [
  { id: "i2", url: "http://img/extra1.jpg", principal: false },
  { id: "i1", url: "http://img/principal.jpg", principal: true },
  { id: "i3", url: "http://img/extra2.jpg", principal: false },
];

function montar(url: string | null = "http://img/principal.jpg") {
  return render(
    <ToastProvider>
      <FotoDoProduto produtoId="p1" url={url} referencia="A-1" />
    </ToastProvider>,
  );
}

beforeEach(() => {
  api.obterProduto.mockReset().mockResolvedValue({ registro: { imagens: IMAGENS }, status: 200 });
});

describe("foto do produto na grade", () => {
  it("clicar na foto abre todas, com a principal primeiro e depois as extras", async () => {
    montar();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Ver as fotos de A-1" }));

    const galeria = await screen.findByRole("dialog", { name: "Fotos de A-1" });
    await waitFor(() => expect(within(galeria).getAllByRole("button", { name: /^Ver a foto/ })).toHaveLength(3));
    expect(within(galeria).getByRole("img", { name: "Foto 1 de 3 de A-1" })).toHaveAttribute("src", "http://img/principal.jpg");
    expect(within(galeria).getByText("1 de 3 fotos")).toBeInTheDocument();

    await userEvent.click(within(galeria).getByRole("button", { name: "Ver a foto 3" }));
    expect(within(galeria).getByRole("img", { name: "Foto 3 de 3 de A-1" })).toHaveAttribute("src", "http://img/extra2.jpg");
  });

  it("as setas (do teclado e da tela) trocam de foto, voltando ao começo no fim", async () => {
    montar();
    await userEvent.click(screen.getByRole("button", { name: "Ver as fotos de A-1" }));
    const galeria = await screen.findByRole("dialog");
    await waitFor(() => expect(within(galeria).getAllByRole("button", { name: /^Ver a foto/ })).toHaveLength(3));

    await userEvent.click(within(galeria).getByRole("button", { name: "Próxima foto" }));
    expect(within(galeria).getByRole("img", { name: /Foto 2 de 3/ })).toHaveAttribute("src", "http://img/extra1.jpg");
    within(galeria).getByRole("group", { name: "Fotos" }).focus();
    await userEvent.keyboard("{ArrowRight}{ArrowRight}");
    expect(within(galeria).getByRole("img", { name: /Foto 1 de 3/ })).toHaveAttribute("src", "http://img/principal.jpg");
    await userEvent.keyboard("{ArrowLeft}");
    expect(within(galeria).getByRole("img", { name: /Foto 3 de 3/ })).toBeInTheDocument();
  });

  it("produto com uma foto só mostra ela, sem setas nem miniaturas", async () => {
    api.obterProduto.mockResolvedValue({ registro: { imagens: [IMAGENS[1]] }, status: 200 });
    montar();
    await userEvent.click(screen.getByRole("button", { name: "Ver as fotos de A-1" }));
    const galeria = await screen.findByRole("dialog");
    await within(galeria).findByText("1 foto");
    expect(within(galeria).queryByRole("button", { name: "Próxima foto" })).not.toBeInTheDocument();
    expect(within(galeria).queryByRole("list", { name: "Miniaturas das fotos" })).not.toBeInTheDocument();
  });

  it("sem foto não há o que abrir: só o quadro tracejado", () => {
    montar(null);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("se as outras fotos não carregarem, mantém a principal e avisa", async () => {
    api.obterProduto.mockRejectedValue(new Error("rede"));
    montar();
    await userEvent.click(screen.getByRole("button", { name: "Ver as fotos de A-1" }));
    const galeria = await screen.findByRole("dialog");
    expect(await screen.findByText("Não foi possível carregar as outras fotos.")).toBeInTheDocument();
    expect(within(galeria).getByRole("img", { name: /A-1/ })).toHaveAttribute("src", "http://img/principal.jpg");
  });
});
