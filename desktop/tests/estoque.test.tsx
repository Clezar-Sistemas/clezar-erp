// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConfirmacaoProvider } from "@/shared/ui/Confirmacao";
import { ToastProvider } from "@/shared/ui/Toasts";
import { AtalhosProvider } from "@/app/atalhos";
import { NavegacaoProvider } from "@/app/navegacao";
import type { RegistroCompleto } from "@/features/estoque/cadastro";

const marcas = vi.hoisted(() => ({
  obterMarca: vi.fn(),
  criarMarca: vi.fn(),
  atualizarMarca: vi.fn(),
  alterarSituacaoDaMarca: vi.fn(),
  carregarMarcas: vi.fn(),
}));
const colecoes = vi.hoisted(() => ({
  obterColecao: vi.fn(),
  criarColecao: vi.fn(),
  atualizarColecao: vi.fn(),
  alterarSituacaoDaColecao: vi.fn(),
  carregarColecoes: vi.fn(),
}));

vi.mock("@/features/estoque/marcas/api", () => marcas);
vi.mock("@/features/estoque/colecoes/api", () => colecoes);

const { CadastroComNomeFormulario } = await import("@/features/estoque/CadastroComNomeFormulario");
const { CadastroComNomeLista } = await import("@/features/estoque/CadastroComNomeLista");
const { CADASTRO_DE_MARCAS } = await import("@/features/estoque/marcas/cadastro");
const { CADASTRO_DE_COLECOES } = await import("@/features/estoque/colecoes/cadastro");

function completo(extra: Partial<RegistroCompleto> = {}): RegistroCompleto {
  return { id: "r1", nome: "Sono Leve", ativo: true, versao: 3, ...extra };
}

function Provedores({ children, rota }: { children: React.ReactNode; rota: string }) {
  return (
    <ToastProvider>
      <ConfirmacaoProvider>
        <AtalhosProvider>
          <NavegacaoProvider inicial={rota}>{children}</NavegacaoProvider>
        </AtalhosProvider>
      </ConfirmacaoProvider>
    </ToastProvider>
  );
}

beforeEach(() => {
  for (const f of [...Object.values(marcas), ...Object.values(colecoes)]) f.mockReset();
  (window as unknown as { clezar?: unknown }).clezar = undefined;
});

// Marca e coleção usam a mesma tela de cadastro com nome: cada uma prova que usa os próprios textos, a própria rota e a própria API.
describe.each([
  { nome: "marca", novo: "Nova marca", cadastrar: "Cadastrar marca", cadastro: CADASTRO_DE_MARCAS, rota: "estoque/marcas", api: marcas, obter: "obterMarca", criar: "criarMarca", atualizar: "atualizarMarca", aviso: "Marca desativada: não aparece nas buscas de produto." },
  { nome: "coleção", novo: "Nova coleção", cadastrar: "Cadastrar coleção", cadastro: CADASTRO_DE_COLECOES, rota: "estoque/colecoes", api: colecoes, obter: "obterColecao", criar: "criarColecao", atualizar: "atualizarColecao", aviso: "Coleção desativada: não aparece nas buscas de produto." },
])("cadastro de $nome", ({ novo, cadastrar, cadastro, rota, api, obter, criar, atualizar, aviso }) => {
  const fn = (nomeDaFuncao: string) => (api as Record<string, ReturnType<typeof vi.fn>>)[nomeDaFuncao]!;

  it.each([
    { modo: "novo", rota: "novo", props: {} },
    { modo: "edição", rota: "r1/editar", props: { id: "r1", editar: true } },
    { modo: "consulta", rota: "r1", props: { id: "r1" } },
  ])("tem o ícone de voltar na ponta esquerda da barra no modo $modo, sem texto", async ({ rota: sufixo, props }) => {
    fn(obter).mockResolvedValue({ registro: completo(), status: 200 });
    render(
      <Provedores rota={`${rota}/${sufixo}`}>
        <CadastroComNomeFormulario cadastro={cadastro} {...props} />
      </Provedores>,
    );

    const voltar = await screen.findByRole("button", { name: "Voltar" });
    expect(screen.getAllByRole("button", { name: "Voltar" })).toHaveLength(1);
    expect(voltar).toHaveAttribute("title", "Voltar");
    expect(voltar).toHaveTextContent("");
    // É o primeiro controle da barra, antes das seções, de "Cancelar" e de "Salvar".
    expect(voltar.parentElement!.firstElementChild).toBe(voltar);
  });

  it("reconhece só as rotas do próprio cadastro", () => {
    expect(cadastro.ehRota(rota)).toBe(true);
    expect(cadastro.ehRota(`${rota}/novo`)).toBe(true);
    expect(cadastro.ehRota(`${rota}sufixo`)).toBe(false);
    expect(cadastro.ehRota("estoque")).toBe(false);
  });

  it("o cadastro novo usa os textos e a API deste cadastro", async () => {
    fn(criar).mockResolvedValue({ ok: true, registro: completo() });
    render(
      <Provedores rota={`${rota}/novo`}>
        <CadastroComNomeFormulario cadastro={cadastro} />
      </Provedores>,
    );

    expect(screen.getByRole("heading", { name: novo })).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Nome"), "  Sono Leve  ");
    await userEvent.click(screen.getByRole("button", { name: cadastrar }));

    await waitFor(() => expect(fn(criar)).toHaveBeenCalledOnce());
    expect(fn(criar).mock.calls[0]?.[0]).toEqual({ nome: "Sono Leve", versao: null });
  });

  it("recusa nome curto sem chamar o servidor", async () => {
    render(
      <Provedores rota={`${rota}/novo`}>
        <CadastroComNomeFormulario cadastro={cadastro} />
      </Provedores>,
    );

    await userEvent.type(screen.getByLabelText("Nome"), "A");
    await userEvent.click(screen.getByRole("button", { name: cadastrar }));

    expect(await screen.findByText("Informe o nome (mínimo 2 letras).")).toBeInTheDocument();
    expect(fn(criar)).not.toHaveBeenCalled();
  });

  it("mostra no campo o erro de nome repetido devolvido pelo servidor", async () => {
    fn(criar).mockResolvedValue({ ok: false, campos: { nome: "Já existe um registro com este nome." } });
    render(
      <Provedores rota={`${rota}/novo`}>
        <CadastroComNomeFormulario cadastro={cadastro} />
      </Provedores>,
    );

    await userEvent.type(screen.getByLabelText("Nome"), "Sono Leve");
    await userEvent.click(screen.getByRole("button", { name: cadastrar }));

    expect(await screen.findByText("Já existe um registro com este nome.")).toBeInTheDocument();
  });

  it("a edição carrega pela API e envia a versão que foi carregada", async () => {
    fn(obter).mockResolvedValue({ registro: completo(), status: 200 });
    fn(atualizar).mockResolvedValue({ ok: true, registro: completo({ versao: 4 }) });
    render(
      <Provedores rota={`${rota}/r1/editar`}>
        <CadastroComNomeFormulario cadastro={cadastro} id="r1" editar />
      </Provedores>,
    );

    expect(await screen.findByDisplayValue("Sono Leve")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Nome"), " Kids");
    await userEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));

    await waitFor(() => expect(fn(atualizar)).toHaveBeenCalledOnce());
    expect(fn(atualizar).mock.calls[0]?.[0]).toBe("r1");
    expect(fn(atualizar).mock.calls[0]?.[1]).toEqual({ nome: "Sono Leve Kids", versao: 3 });
  });

  it("a cópia cria um registro novo, sem versão", async () => {
    fn(obter).mockResolvedValue({ registro: completo(), status: 200 });
    fn(criar).mockResolvedValue({ ok: true, registro: completo({ id: "r2" }) });
    render(
      <Provedores rota={`${rota}/r1/duplicar`}>
        <CadastroComNomeFormulario cadastro={cadastro} id="r1" duplicar />
      </Provedores>,
    );

    expect(await screen.findByDisplayValue("Sono Leve")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: cadastrar }));

    await waitFor(() => expect(fn(criar)).toHaveBeenCalledOnce());
    expect(fn(criar).mock.calls[0]?.[0]).toEqual({ nome: "Sono Leve", versao: null });
    expect(fn(atualizar)).not.toHaveBeenCalled();
  });

  it("desativado mostra o aviso deste cadastro", async () => {
    fn(obter).mockResolvedValue({ registro: completo({ ativo: false }), status: 200 });
    render(
      <Provedores rota={`${rota}/r1`}>
        <CadastroComNomeFormulario cadastro={cadastro} id="r1" />
      </Provedores>,
    );

    expect(await screen.findByText(aviso)).toBeInTheDocument();
  });
});

describe("lista de um cadastro com nome", () => {
  it("o ícone abre o registro e as demais ações, com a inativação, ficam no menu de três pontos", async () => {
    marcas.carregarMarcas.mockResolvedValue({ itens: [{ id: "r1", nome: "Sono Leve", ativo: true }], total: 1 });
    marcas.alterarSituacaoDaMarca.mockResolvedValue(true);
    render(
      <Provedores rota="estoque/marcas">
        <CadastroComNomeLista cadastro={CADASTRO_DE_MARCAS} />
      </Provedores>,
    );

    await screen.findByText("Sono Leve");
    // Só "Abrir" é botão da linha; visualizar, duplicar e inativar não estão soltos.
    expect(screen.getByRole("button", { name: "Abrir Sono Leve" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Inativar/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Visualizar/ })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Mais opções" }));
    expect(screen.getAllByRole("menuitem").map((i) => i.textContent)).toEqual(["Visualizar", "Duplicar", "Inativar"]);

    // Inativar pergunta antes e só então chama o servidor.
    await userEvent.click(screen.getByRole("menuitem", { name: "Inativar" }));
    await userEvent.click(await screen.findByRole("button", { name: "Inativar" }));
    await waitFor(() => expect(marcas.alterarSituacaoDaMarca).toHaveBeenCalledWith("r1", false));
  });
});
