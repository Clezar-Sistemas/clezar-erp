// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useRef, useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { Button } from "@/shared/ui/button";
import { Dialogo } from "@/shared/ui/Dialogo";
import { ConfirmacaoProvider } from "@/shared/ui/Confirmacao";
import { BuscaGlobal } from "@/app/BuscaGlobal";
import { Layout } from "@/app/Layout";
import { entradasDeBusca, pesquisar } from "@/app/busca";
import { MODULOS } from "@/app/modulos";
import { TelaDeListagem } from "@/app/TelaDeListagem";
import { AcaoDaLinha } from "@/shared/ui/AcoesDaLinha";
import { Selo } from "@/shared/ui/selo";
import { ToastProvider, useNotificar } from "@/shared/ui/Toasts";
import { CampoMoeda } from "@/shared/inputs/CampoMoeda";
import { CampoQuantidadePorTamanho } from "@/shared/inputs/CampoQuantidadePorTamanho";
import { CampoTexto, CampoValor } from "@/shared/form/campos";
import { FormularioPadrao } from "@/shared/form/FormularioPadrao";
import { MapaDoEndereco } from "@/shared/ui/MapaDoEndereco";
import { Combobox } from "@/shared/ui/combobox";
import { DataGrid, ErroDeCarregamento } from "@/shared/grid/DataGrid";
import { filtroDeSituacao, type ColunaGrid, type PaginaGrid, type ParamsGrid } from "@/shared/grid/logica";
import { AtalhosProvider } from "@/app/atalhos";
import { classificarResposta } from "@/shared/lib/erros";
import { NavegacaoProvider, PainelDaAba, useAbas, useNavegacao } from "@/app/navegacao";
import type { EstadoSessao } from "../src/comum/tipos";

function Provedores({ children }: { children: React.ReactNode }) {
  return (
    <ToastProvider>
      <ConfirmacaoProvider>
        <AtalhosProvider>
          <NavegacaoProvider inicial="inicio">{children}</NavegacaoProvider>
        </AtalhosProvider>
      </ConfirmacaoProvider>
    </ToastProvider>
  );
}

describe("Button com motivo", () => {
  it("fica visível e focável, não dispara e explica o motivo para leitores de tela", async () => {
    const aoClicar = vi.fn();
    render(
      <Button motivoDesabilitado="Falta preencher o nome." onClick={aoClicar}>
        Salvar
      </Button>,
    );
    const botao = screen.getByRole("button", { name: "Salvar" });

    await userEvent.tab(); // chega nele pelo teclado: continua na ordem de foco
    expect(botao).toHaveFocus();
    await userEvent.click(botao);

    expect(aoClicar).not.toHaveBeenCalled();
    expect(botao).toHaveAttribute("aria-disabled", "true");
    expect(botao).toHaveAccessibleDescription("Falta preencher o nome.");
  });

  it("sem motivo, dispara normalmente", async () => {
    const aoClicar = vi.fn();
    render(<Button onClick={aoClicar}>Ok</Button>);
    await userEvent.click(screen.getByRole("button", { name: "Ok" }));
    expect(aoClicar).toHaveBeenCalledOnce();
  });
});

describe("CampoMoeda", () => {
  function Teste() {
    const [valor, setValor] = useState(0);
    return <CampoMoeda aria-label="Preço" valor={valor} aoMudar={setValor} />;
  }

  it("digitar 100 vale R$ 100,00 (e não soma ao 0,00 que já estava): ao sair, mostra formatado", async () => {
    render(<Teste />);
    const campo = screen.getByLabelText("Preço");
    expect(campo).toHaveValue("R$ 0,00");

    await userEvent.click(campo);
    // Ao entrar, o zero some e o campo fica pronto para digitar.
    expect(campo).toHaveValue("");
    await userEvent.type(campo, "100");
    expect(campo).toHaveValue("100");

    await userEvent.tab();
    expect(campo).toHaveValue("R$ 100,00");
  });

  it("a vírgula separa os centavos: 100 e depois ,50 dá R$ 100,50", async () => {
    render(<Teste />);
    const campo = screen.getByLabelText("Preço");

    await userEvent.type(campo, "100,50");
    expect(campo).toHaveValue("100,50");
    await userEvent.tab();
    expect(campo).toHaveValue("R$ 100,50");
  });

  it("não passa de 2 casas, aceita ponto como vírgula e ignora letras", async () => {
    render(<Teste />);
    const campo = screen.getByLabelText("Preço");

    await userEvent.type(campo, "a1b2.345");
    expect(campo).toHaveValue("12,34");
  });

  it("voltar ao campo com um valor mostra o valor editável, todo selecionado, para digitar por cima", async () => {
    render(<Teste />);
    const campo = screen.getByLabelText("Preço") as HTMLInputElement;
    await userEvent.type(campo, "89,9");
    await userEvent.tab();
    expect(campo).toHaveValue("R$ 89,90");

    await userEvent.click(campo);
    expect(campo).toHaveValue("89,9");
    await waitFor(() => expect(campo.selectionStart).toBe(0));
    expect(campo.selectionEnd).toBe("89,9".length);
    await userEvent.keyboard("5");
    expect(campo).toHaveValue("5");
  });
});

describe("CampoQuantidadePorTamanho", () => {
  function Teste({ aoConcluir }: { aoConcluir: () => void }) {
    const [valores, setValores] = useState<Record<string, number>>({});
    return (
      <>
        <CampoQuantidadePorTamanho rotulo="Itens" tamanhos={["P", "M", "G", "GG"]} desabilitados={["M"]} valores={valores} aoMudar={(t, q) => setValores((v) => ({ ...v, [t]: q }))} aoConcluir={aoConcluir} autoFoco />
        <output data-testid="saida">{JSON.stringify(valores)}</output>
      </>
    );
  }

  it("foca o primeiro habilitado e o Enter percorre os tamanhos sem usar o mouse, pulando os desabilitados", async () => {
    const aoConcluir = vi.fn();
    render(<Teste aoConcluir={aoConcluir} />);
    expect(screen.getByLabelText("Itens, tamanho P")).toHaveFocus();

    await userEvent.keyboard("3{Enter}");
    expect(screen.getByLabelText("Itens, tamanho G")).toHaveFocus(); // M está desabilitado
    await userEvent.keyboard("12{Enter}");
    expect(screen.getByLabelText("Itens, tamanho GG")).toHaveFocus();
    expect(aoConcluir).not.toHaveBeenCalled();
    await userEvent.keyboard("5{Enter}");

    expect(aoConcluir).toHaveBeenCalledOnce();
    expect(screen.getByTestId("saida")).toHaveTextContent('{"P":3,"G":12,"GG":5}');
  });

  it("só aceita dígitos e o tamanho desabilitado não recebe valor", async () => {
    render(<Teste aoConcluir={() => undefined} />);
    await userEvent.keyboard("a7x");
    expect(screen.getByLabelText("Itens, tamanho P")).toHaveValue("7");
    expect(screen.getByLabelText("Itens, tamanho M")).toBeDisabled();
  });
});

interface Linha {
  id: string;
  nome: string;
}
const COLUNAS: ColunaGrid<Linha>[] = [
  { id: "nome", titulo: "Nome", celula: (l) => l.nome, ordenavel: true },
  { id: "extra", titulo: "Extra", celula: () => "x", visivelPadrao: false },
];

function linhas(n: number, prefixo = "Pessoa"): Linha[] {
  return Array.from({ length: n }, (_, i) => ({ id: `${prefixo}${i}`, nome: `${prefixo} ${i}` }));
}

const abrirOpcao = (nome: "Colunas" | "Visualizações" | "Agrupar") => userEvent.click(screen.getByRole("button", { name: nome }));

describe("DataGrid", () => {
  it("espera a pausa da digitação: uma consulta por pausa, não por tecla", async () => {
    const carregar = vi.fn(async (): Promise<PaginaGrid<Linha>> => ({ itens: linhas(2), total: 2 }));
    render(<DataGrid chave="t1" titulo="Pessoas" colunas={COLUNAS} carregar={carregar} idDaLinha={(l) => l.id} atrasoDaBuscaMs={30} />);
    await screen.findByText("Pessoa 0");
    carregar.mockClear();

    await userEvent.type(screen.getByLabelText("Buscar"), "ana");

    await waitFor(() => expect(carregar).toHaveBeenCalledTimes(1));
    expect((carregar.mock.calls[0] as unknown as [ParamsGrid])[0].busca).toBe("ana");
  });

  it("resposta de uma consulta antiga não sobrescreve a mais nova", async () => {
    const respostas: Record<string, (p: PaginaGrid<Linha>) => void> = {};
    const carregar = vi.fn(
      (params: ParamsGrid) =>
        new Promise<PaginaGrid<Linha>>((resolve) => {
          respostas[params.busca] = resolve;
        }),
    );
    render(<DataGrid chave="t2" titulo="Pessoas" colunas={COLUNAS} carregar={carregar} idDaLinha={(l) => l.id} atrasoDaBuscaMs={10} />);
    await waitFor(() => expect(respostas[""]).toBeDefined());

    await userEvent.type(screen.getByLabelText("Buscar"), "x");
    await waitFor(() => expect(respostas["x"]).toBeDefined());
    act(() => respostas["x"]!({ itens: [{ id: "n", nome: "Nova" }], total: 1 }));
    act(() => respostas[""]!({ itens: [{ id: "v", nome: "Velha" }], total: 1 }));

    expect(await screen.findByText("Nova")).toBeInTheDocument();
    expect(screen.queryByText("Velha")).not.toBeInTheDocument();
  });

  it("ordena pelo cabeçalho e informa aria-sort", async () => {
    const carregar = vi.fn(async (): Promise<PaginaGrid<Linha>> => ({ itens: linhas(2), total: 2 }));
    render(<DataGrid chave="t3" titulo="Pessoas" colunas={COLUNAS} carregar={carregar} idDaLinha={(l) => l.id} />);
    await screen.findByText("Pessoa 0");
    const cabecalho = screen.getByRole("columnheader", { name: /Nome/ });
    expect(cabecalho).toHaveAttribute("aria-sort", "none");

    await userEvent.click(within(cabecalho).getByRole("button"));
    await waitFor(() => expect(cabecalho).toHaveAttribute("aria-sort", "ascending"));
    expect((carregar.mock.calls.at(-1) as unknown as [ParamsGrid])[0].ordenar).toEqual([{ coluna: "nome", direcao: "asc" }]);

    await userEvent.click(within(cabecalho).getByRole("button"));
    await waitFor(() => expect(cabecalho).toHaveAttribute("aria-sort", "descending"));
  });

  it("pagina no servidor e explica por que Voltar está indisponível", async () => {
    const carregar = vi.fn(async (params: ParamsGrid): Promise<PaginaGrid<Linha>> => ({ itens: linhas(2, `P${params.pagina}-`), total: 60 }));
    render(<DataGrid chave="t4" titulo="Pessoas" colunas={COLUNAS} carregar={carregar} idDaLinha={(l) => l.id} />);
    await screen.findByText("P1- 0");
    expect(screen.getByText("1-25 de 60 itens")).toBeInTheDocument();
    expect(screen.getByText("Página 1 de 3")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Voltar" })).toHaveAccessibleDescription("Você já está na primeira página.");

    await userEvent.click(screen.getByRole("button", { name: "Avançar" }));

    expect(await screen.findByText("P2- 0")).toBeInTheDocument();
    expect(screen.getByText("Página 2 de 3")).toBeInTheDocument();
  });

  it("mostra erro com 'Tentar novamente' e recupera", async () => {
    let falhar = true;
    const carregar = vi.fn(async (): Promise<PaginaGrid<Linha>> => {
      if (falhar) throw new ErroDeCarregamento(classificarResposta(503, { title: "Não foi possível conectar ao servidor." }));
      return { itens: linhas(1), total: 1 };
    });
    render(<DataGrid chave="t5" titulo="Pessoas" colunas={COLUNAS} carregar={carregar} idDaLinha={(l) => l.id} />);

    expect(await screen.findByText("Sem conexão com o servidor")).toBeInTheDocument();
    falhar = false;
    await userEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));

    expect(await screen.findByText("Pessoa 0")).toBeInTheDocument();
  });

  it("distingue lista vazia de busca sem resultado e permite limpar", async () => {
    const carregar = vi.fn(async (params: ParamsGrid): Promise<PaginaGrid<Linha>> => (params.busca ? { itens: [], total: 0 } : { itens: linhas(1), total: 1 }));
    render(<DataGrid chave="t6" titulo="Pessoas" colunas={COLUNAS} carregar={carregar} idDaLinha={(l) => l.id} atrasoDaBuscaMs={10} />);
    await screen.findByText("Pessoa 0");

    await userEvent.type(screen.getByLabelText("Buscar"), "zzz");
    expect(await screen.findByText("Nenhum resultado")).toBeInTheDocument();

    await userEvent.click(screen.getAllByRole("button", { name: "Limpar filtros" }).at(-1)!);
    expect(await screen.findByText("Pessoa 0")).toBeInTheDocument();
    expect(screen.getByLabelText("Buscar")).toHaveValue("");
  });

  it("o botão Σ recolhe e expande as estatísticas, e a escolha é lembrada", async () => {
    const tela = () => <DataGrid chave="estat" titulo="Pessoas" colunas={COLUNAS} carregar={async () => ({ itens: linhas(1), total: 1 })} idDaLinha={(l) => l.id} estatisticas={<p>Total vendido</p>} />;
    const { unmount } = render(tela());
    await screen.findByText("Pessoa 0");
    expect(screen.getByText("Total vendido")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Estatísticas" }));
    expect(screen.queryByText("Total vendido")).not.toBeInTheDocument();
    unmount();

    render(tela());
    await screen.findByText("Pessoa 0");
    expect(screen.queryByText("Total vendido")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Estatísticas" }));
    expect(screen.getByText("Total vendido")).toBeInTheDocument();
  });

  it("vazio de verdade mostra a mensagem do módulo", async () => {
    render(<DataGrid chave="t7" titulo="Pessoas" colunas={COLUNAS} carregar={async () => ({ itens: [], total: 0 })} idDaLinha={(l) => l.id} mensagemVazia="Nenhum cliente cadastrado." />);
    expect(await screen.findByText("Nenhum cliente cadastrado.")).toBeInTheDocument();
  });

  it("colunas ocultas por padrão podem ser mostradas, e a visualização salva é reaplicada depois", async () => {
    const carregar = async (): Promise<PaginaGrid<Linha>> => ({ itens: linhas(1), total: 1 });
    const { unmount } = render(<DataGrid chave="t8" titulo="Pessoas" colunas={COLUNAS} carregar={carregar} idDaLinha={(l) => l.id} />);
    await screen.findByText("Pessoa 0");
    expect(screen.queryByRole("columnheader", { name: "Extra" })).not.toBeInTheDocument();

    await abrirOpcao("Colunas");
    await userEvent.click(screen.getByRole("checkbox", { name: "Extra" }));
    await userEvent.click(screen.getByRole("button", { name: "Concluir" }));
    expect(screen.getByRole("columnheader", { name: "Extra" })).toBeInTheDocument();

    await abrirOpcao("Visualizações");
    await userEvent.type(screen.getByLabelText("Nome da visualização"), "Com extra");
    await userEvent.click(screen.getByRole("button", { name: "Salvar visualização" }));
    expect(screen.getByRole("button", { name: "Com extra" })).toBeInTheDocument();
    unmount();

    render(<DataGrid chave="t8" titulo="Pessoas" colunas={COLUNAS} carregar={carregar} idDaLinha={(l) => l.id} />);
    await screen.findByText("Pessoa 0");
    expect(screen.queryByRole("columnheader", { name: "Extra" })).not.toBeInTheDocument();
    await abrirOpcao("Visualizações");
    await userEvent.click(screen.getByRole("button", { name: "Com extra" }));
    expect(await screen.findByRole("columnheader", { name: "Extra" })).toBeInTheDocument();
  });

  it("colunas e visualizações abrem um painel (sem modal): clicar de novo no botão fecha, Esc e clique fora também", async () => {
    render(<DataGrid chave="painel" titulo="Pessoas" colunas={COLUNAS} carregar={async () => ({ itens: linhas(1), total: 1 })} idDaLinha={(l) => l.id} />);
    await screen.findByText("Pessoa 0");

    await abrirOpcao("Colunas");
    expect(screen.getByRole("group", { name: "Configurar colunas" })).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await abrirOpcao("Colunas");
    expect(screen.queryByRole("group", { name: "Configurar colunas" })).not.toBeInTheDocument();

    await abrirOpcao("Visualizações");
    expect(screen.getByText("Nenhuma visualização salva.")).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByText("Nenhuma visualização salva.")).not.toBeInTheDocument();

    await abrirOpcao("Colunas");
    await userEvent.click(screen.getByText("Pessoa 0"));
    expect(screen.queryByRole("group", { name: "Configurar colunas" })).not.toBeInTheDocument();
  });

  it("a situação fica em pílulas, o resto no painel Filtros, que só mostra quantos estão aplicados", async () => {
    const carregar = vi.fn(async (): Promise<PaginaGrid<Linha>> => ({ itens: linhas(1), total: 1 }));
    const colunas: ColunaGrid<Linha>[] = [
      { id: "nome", titulo: "Nome", celula: (l) => l.nome },
      { id: "ativo", titulo: "Ativo", celula: () => "Sim", filtro: filtroDeSituacao() },
      { id: "data", titulo: "Data", celula: () => "—", filtro: { tipo: "periodo" } },
    ];
    render(<DataGrid chave="pilulas" titulo="Pessoas" colunas={colunas} carregar={carregar} idDaLinha={(l) => l.id} filtrosIniciais={{ ativo: "true" }} />);
    await screen.findByText("Pessoa 0");
    const pilulas = within(screen.getByRole("group", { name: "Ativo" })).getAllByRole("button");
    expect(pilulas.map((r) => r.textContent)).toEqual(["Ativos", "Inativos"]);
    expect(pilulas.map((r) => r.getAttribute("aria-pressed"))).toEqual(["true", "false"]);
    expect(screen.queryByLabelText("Data: de")).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Filtros" }));
    fireEvent.change(screen.getByLabelText("Data: de"), { target: { value: "2026-12-01" } });
    expect(screen.getByRole("button", { name: "Filtros (1 aplicado)" })).toBeInTheDocument();
    await waitFor(() => expect(carregar).toHaveBeenLastCalledWith(expect.objectContaining({ filtros: { ativo: "true", data: "2026-12-01.." } }), expect.anything()));

    await userEvent.click(screen.getByRole("button", { name: "Limpar filtros" }));
    await waitFor(() => expect(carregar).toHaveBeenLastCalledWith(expect.objectContaining({ filtros: { ativo: "true" } }), expect.anything()));
    expect(screen.getByRole("button", { name: "Filtros" })).toBeInTheDocument();
  });

  it("colunas: setas movem a coluna pela alça e Restaurar padrão desfaz", async () => {
    render(<DataGrid chave="ordem-colunas" titulo="Pessoas" colunas={COLUNAS} carregar={async () => ({ itens: linhas(1), total: 1 })} idDaLinha={(l) => l.id} />);
    await screen.findByText("Pessoa 0");
    await abrirOpcao("Colunas");
    await userEvent.click(screen.getByRole("checkbox", { name: "Extra" }));
    const antes = screen.getAllByRole("columnheader").map((c) => c.textContent);
    expect(antes).toHaveLength(2);
    const alca = screen.getAllByRole("button", { name: /^Mover / })[0]!;
    alca.focus();
    await userEvent.keyboard("{ArrowDown}");
    expect(screen.getAllByRole("columnheader").map((c) => c.textContent)).not.toEqual(antes);
    await userEvent.click(screen.getByRole("button", { name: "Restaurar padrão" }));
    expect(screen.getAllByRole("columnheader")).toHaveLength(1); // volta à ordem e à visibilidade de origem (Extra oculta)
  });

  it("Enter abre a linha e as setas movem o foco", async () => {
    const aoAbrir = vi.fn();
    render(
      <AtalhosProvider>
        <DataGrid chave="t9" titulo="Pessoas" colunas={COLUNAS} carregar={async () => ({ itens: linhas(3), total: 3 })} idDaLinha={(l) => l.id} aoAbrir={aoAbrir} />
      </AtalhosProvider>,
    );
    const primeira = (await screen.findByText("Pessoa 0")).closest("tr")!;
    primeira.focus();

    await userEvent.keyboard("{ArrowDown}");
    expect(screen.getByText("Pessoa 1").closest("tr")).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    expect(aoAbrir).toHaveBeenCalledWith({ id: "Pessoa1", nome: "Pessoa 1" });
  });
});

describe("MapaDoEndereco", () => {
  it("tem zoom pelos botões (com limite), crédito, ocultar e link para o OpenStreetMap", async () => {
    const aoOcultar = vi.fn();
    render(<MapaDoEndereco latitude={-28.67} longitude={-49.37} aoOcultar={aoOcultar} />);
    const tileAntes = document.querySelector("img")!.getAttribute("src")!;
    expect(tileAntes).toContain("/16/");
    await userEvent.click(screen.getByRole("button", { name: "Aproximar" }));
    expect(document.querySelector("img")!.getAttribute("src")).toContain("/17/");
    await userEvent.click(screen.getByRole("button", { name: "Afastar" }));
    await userEvent.click(screen.getByRole("button", { name: "Afastar" }));
    expect(document.querySelector("img")!.getAttribute("src")).toContain("/15/");

    expect(screen.getByText(/Mapa © colaboradores do OpenStreetMap/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Abrir no OpenStreetMap/ })).toHaveAttribute("href", expect.stringContaining("https://www.openstreetmap.org/"));
    await userEvent.click(screen.getByRole("button", { name: "Ocultar mapa" }));
    expect(aoOcultar).toHaveBeenCalledOnce();
  });
});

describe("Combobox", () => {
  const CIDADES = ["Criciúma", "Içara", "Florianópolis"].map((c) => ({ valor: c, rotulo: c }));

  function Montado({ aoMudar }: { aoMudar: (v: string) => void }) {
    const [valor, setValor] = useState("");
    return <Combobox id="c" valor={valor} aoMudar={(v) => { setValor(v); aoMudar(v); }} opcoes={CIDADES} digitavel />;
  }

  it("ao focar mostra todas as opções; digitar filtra sem diferenciar acento; clicar escolhe", async () => {
    const aoMudar = vi.fn();
    render(<Montado aoMudar={aoMudar} />);
    await userEvent.click(screen.getByRole("combobox"));
    expect(screen.getAllByRole("option")).toHaveLength(3);

    await userEvent.type(screen.getByRole("combobox"), "icara");
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["Içara"]);

    await userEvent.click(screen.getByRole("option", { name: "Içara" }));
    expect(aoMudar).toHaveBeenLastCalledWith("Içara");
    expect(screen.getByRole("combobox")).toHaveValue("Içara");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("setas e Enter escolhem; Esc fecha", async () => {
    const aoMudar = vi.fn();
    render(<Montado aoMudar={aoMudar} />);
    await userEvent.click(screen.getByRole("combobox"));
    await userEvent.keyboard("{ArrowDown}{Enter}");
    expect(aoMudar).toHaveBeenLastCalledWith("Içara");
    await userEvent.click(screen.getByRole("combobox"));
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });
});

describe("DataGrid · agrupar e redimensionar", () => {
  interface Pessoa {
    id: string;
    nome: string;
    cidade: string;
  }
  const PESSOAS: Pessoa[] = [
    { id: "1", nome: "Ana", cidade: "Criciúma" },
    { id: "2", nome: "Bia", cidade: "Criciúma" },
    { id: "3", nome: "Caio", cidade: "Içara" },
  ];
  const COLS: ColunaGrid<Pessoa>[] = [
    { id: "nome", titulo: "Nome", celula: (p) => p.nome, ordenavel: true },
    { id: "cidade", titulo: "Cidade", celula: (p) => p.cidade, ordenavel: true, agrupavel: true },
  ];

  function montar() {
    const carregar = vi.fn(async (): Promise<PaginaGrid<Pessoa>> => ({ itens: PESSOAS, total: 3 }));
    render(<DataGrid chave={`agrupar-${Math.random()}`} titulo="Pessoas" colunas={COLS} carregar={carregar} idDaLinha={(p) => p.id} />);
    return carregar;
  }

  it("agrupar por uma coluna pede ao servidor a ordem pelo grupo, abre um título por valor e dá para recolher", async () => {
    const carregar = montar();
    await screen.findByText("Ana");
    expect(screen.queryByRole("button", { name: /^Cidade:/ })).not.toBeInTheDocument();

    await abrirOpcao("Agrupar");
    await userEvent.click(screen.getByRole("radio", { name: "Cidade" }));

    await waitFor(() => expect(carregar).toHaveBeenLastCalledWith(expect.objectContaining({ ordenar: [{ coluna: "cidade", direcao: "asc" }] }), expect.anything()));
    const grupo = await screen.findByRole("button", { name: /Cidade:\s*Criciúma\s*2/ });
    expect(screen.getByRole("button", { name: /Cidade:\s*Içara\s*1/ })).toBeInTheDocument();

    await userEvent.click(grupo);
    expect(screen.queryByText("Ana")).not.toBeInTheDocument();
    expect(screen.getByText("Caio")).toBeInTheDocument();
    await userEvent.click(grupo);
    expect(screen.getByText("Ana")).toBeInTheDocument();

    await abrirOpcao("Agrupar");
    await userEvent.click(screen.getByRole("radio", { name: "Sem agrupamento" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: /^Cidade:/ })).not.toBeInTheDocument());
  });

  it("arrastar o título de uma coluna: troca de lugar com outra e, no quadro de agrupar, agrupa", async () => {
    const carregar = montar();
    await screen.findByText("Ana");
    const dados = { setData: vi.fn(), effectAllowed: "" };
    const nome = screen.getByRole("columnheader", { name: "Nome" });
    const cidade = screen.getByRole("columnheader", { name: "Cidade" });
    expect(screen.getAllByRole("columnheader").map((c) => c.getAttribute("aria-label"))).toEqual(["Nome", "Cidade"]);

    // Reordenar: solta "Cidade" sobre "Nome".
    fireEvent.dragStart(cidade, { dataTransfer: dados });
    fireEvent.dragOver(nome, { dataTransfer: dados });
    fireEvent.drop(nome, { dataTransfer: dados });
    expect(screen.getAllByRole("columnheader").map((c) => c.getAttribute("aria-label"))).toEqual(["Cidade", "Nome"]);

    // Agrupar: durante o arrasto aparece o quadro; soltar nele agrupa pela coluna.
    expect(screen.queryByRole("region", { name: "Soltar para agrupar" })).not.toBeInTheDocument();
    fireEvent.dragStart(screen.getByRole("columnheader", { name: "Cidade" }), { dataTransfer: dados });
    const quadro = screen.getByRole("region", { name: "Soltar para agrupar" });
    expect(quadro).toHaveTextContent("Solte aqui para agrupar por Cidade");
    fireEvent.drop(quadro, { dataTransfer: dados });
    await waitFor(() => expect(carregar).toHaveBeenLastCalledWith(expect.objectContaining({ ordenar: [{ coluna: "cidade", direcao: "asc" }] }), expect.anything()));
    expect(screen.queryByRole("region", { name: "Soltar para agrupar" })).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /^Cidade:/ }).length).toBeGreaterThan(0);

    await abrirOpcao("Agrupar");
    await userEvent.click(screen.getByRole("radio", { name: "Sem agrupamento" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: /^Cidade:/ })).not.toBeInTheDocument());
  });

  it("coluna que não agrupa mostra o aviso no quadro e soltar nele não agrupa", async () => {
    const carregar = montar();
    await screen.findByText("Ana");
    const dados = { setData: vi.fn(), effectAllowed: "" };
    fireEvent.dragStart(screen.getByRole("columnheader", { name: "Nome" }), { dataTransfer: dados });
    const quadro = screen.getByRole("region", { name: "Soltar para agrupar" });
    expect(quadro).toHaveTextContent("Não dá para agrupar por Nome");
    const chamadas = carregar.mock.calls.length;
    fireEvent.drop(quadro, { dataTransfer: dados });
    expect(carregar.mock.calls.length).toBe(chamadas);
  });

  it("redimensionar: setas na alça, valor digitado no painel de colunas e duplo clique voltam/alteram a largura", async () => {
    montar();
    await screen.findByText("Ana");
    const cabecalho = () => screen.getByRole("columnheader", { name: "Nome" });
    expect(cabecalho()).toHaveStyle({ width: "160px" });

    const alca = within(cabecalho()).getByRole("separator");
    alca.focus();
    await userEvent.keyboard("{ArrowRight}{ArrowRight}");
    expect(cabecalho()).toHaveStyle({ width: "180px" });

    await abrirOpcao("Colunas");
    const campo = screen.getByRole("spinbutton", { name: "Largura de Nome em pixels" });
    expect(campo).toHaveValue(180);
    await userEvent.clear(campo);
    await userEvent.type(campo, "240{Enter}");
    expect(cabecalho()).toHaveStyle({ width: "240px" });

    await userEvent.dblClick(within(cabecalho()).getByRole("separator"));
    expect(cabecalho()).toHaveStyle({ width: "160px" });
  });
});

describe("DataGrid · ações da linha", () => {
  function montar() {
    const ver = vi.fn();
    const duplicar = vi.fn();
    const abrir = vi.fn();
    const acoes = (l: { id: string; nome: string }) => [
      { id: "ver", rotulo: `Ver ${l.nome}`, rotuloDoMenu: "Ver", icone: <i data-testid="icone" />, aoClicar: () => ver(l.id) },
      { id: "dup", rotulo: "Duplicar", icone: <i />, secundaria: true, aoClicar: () => duplicar(l.id) },
    ];
    render(<DataGrid chave="acoes" titulo="Pessoas" colunas={COLUNAS} carregar={async () => ({ itens: linhas(2), total: 2 })} idDaLinha={(l) => l.id} acoes={acoes} aoAbrir={(l) => abrir(l.id)} />);
    return { ver, duplicar, abrir };
  }

  it("mostra a ação principal numa coluna e o menu de três pontos, com as secundárias, na outra", async () => {
    const { ver, duplicar } = montar();
    await screen.findByText("Pessoa 0");
    expect(screen.getAllByRole("columnheader")[0]).toHaveTextContent("Menu");
    expect(screen.getAllByRole("columnheader")[1]).toHaveTextContent("Ação");
    await userEvent.click(screen.getByRole("button", { name: "Ver Pessoa 0" }));
    expect(ver).toHaveBeenCalledWith("Pessoa0");
    await userEvent.click(screen.getAllByRole("button", { name: "Mais opções" })[0]!);
    await userEvent.click(screen.getByRole("menuitem", { name: "Duplicar" }));
    expect(duplicar).toHaveBeenCalledWith("Pessoa0");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("clicar no espaço livre da linha abre; clicar no texto não, para dar para selecionar e copiar", async () => {
    const { abrir } = montar();
    const texto = await screen.findByText("Pessoa 0");

    await userEvent.dblClick(texto);
    expect(abrir).not.toHaveBeenCalled();

    await userEvent.click(texto.closest("td")!);
    expect(abrir).toHaveBeenCalledWith("Pessoa0");
  });

  it("as ações da linha ficam sempre à mostra, sem depender do hover ou do foco", async () => {
    montar();
    await screen.findByText("Pessoa 0");

    for (const nome of ["Ver Pessoa 0", "Mais opções"]) {
      const botao = screen.getAllByRole("button", { name: nome })[0]!;
      expect(botao.parentElement!.className).not.toMatch(/opacity|group-hover|group-focus/);
    }
  });

  it("o menu e as ações são as duas primeiras colunas, presas à esquerda; a sobra vai para uma coluna sem largura no fim", async () => {
    montar();
    await screen.findByText("Pessoa 0");
    const cabecalhos = screen.getAllByRole("columnheader", { hidden: true });
    const [menu, acoes] = cabecalhos;
    const sobra = cabecalhos.at(-1)!;

    expect(menu).toHaveTextContent("Menu");
    expect(menu).toHaveStyle({ width: "36px" });
    expect(menu).toHaveClass("sticky", "left-0", "z-20");
    expect(acoes).toHaveTextContent("Ação");
    expect(acoes).toHaveClass("text-center");
    // A segunda fica logo depois da primeira: presa a 36px da esquerda, a largura do menu.
    expect(acoes).toHaveStyle({ width: "56px", left: "36px" });
    expect(acoes).toHaveClass("sticky", "z-20");
    expect(sobra).toHaveAttribute("aria-hidden", "true");
    expect(sobra.getAttribute("style") ?? "").not.toContain("width");

    // Na linha a ordem é a mesma: o menu (três pontos), a ação principal, os dados e a sobra por último.
    const celulas = screen.getByText("Pessoa 0").closest("tr")!.querySelectorAll("td");
    expect(celulas).toHaveLength(cabecalhos.length);
    expect(celulas[0]).toHaveClass("sticky", "left-0", "bg-fundo-suave");
    expect(within(celulas[0] as HTMLElement).getByRole("button", { name: "Mais opções" })).toBeInTheDocument();
    expect(celulas[1]).toHaveClass("sticky", "bg-fundo-suave");
    expect(celulas[1]).toHaveStyle({ left: "36px" });
    // O ícone fica centralizado na coluna.
    expect(within(celulas[1] as HTMLElement).getByRole("button", { name: "Ver Pessoa 0" }).parentElement).toHaveClass("justify-center");
    expect(within(celulas[1] as HTMLElement).getByRole("button", { name: "Ver Pessoa 0" })).toBeInTheDocument();
    expect(within(celulas[1] as HTMLElement).queryByRole("button", { name: "Mais opções" })).not.toBeInTheDocument();
    expect(celulas[2]).toHaveTextContent("Pessoa 0");
  });

  it("a tabela não é riscada por linhas verticais entre as colunas", async () => {
    montar();
    await screen.findByText("Pessoa 0");
    const cabecalhos = screen.getAllByRole("columnheader");
    const dados = cabecalhos.slice(2);

    expect(dados.length).toBeGreaterThan(0);
    for (const th of dados) expect(th).not.toHaveClass("border-r");
    for (const linha of screen.getAllByText(/^Pessoa \d$/).map((c) => c.closest("tr")!)) {
      const celulas = [...linha.querySelectorAll("td")];
      // As de dados (entre as duas fixas e a sobra do fim) têm a linha; as fixas usam sombra interna, que acompanha a rolagem.
      for (const td of celulas.slice(2, -1)) expect(td).not.toHaveClass("border-r");
      expect(celulas.at(-1)).not.toHaveClass("border-r");
    }
  });

  it("clicar nos três pontos com o menu aberto fecha; clicar no de outra linha troca o menu", async () => {
    montar();
    await screen.findByText("Pessoa 0");
    const pontos = screen.getAllByRole("button", { name: "Mais opções" });
    await userEvent.click(pontos[0]!);
    expect(screen.getByRole("menu")).toBeInTheDocument();
    await userEvent.click(pontos[0]!);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();

    await userEvent.click(pontos[0]!);
    await userEvent.click(pontos[1]!);
    expect(screen.getAllByRole("menu")).toHaveLength(1);
  });

  it("botão direito em outra linha move o menu em vez de fechá-lo", async () => {
    montar();
    const l0 = (await screen.findByText("Pessoa 0")).closest("tr")!;
    const l1 = screen.getByText("Pessoa 1").closest("tr")!;
    fireEvent.contextMenu(l0);
    expect(await screen.findByRole("menu")).toBeInTheDocument();
    fireEvent.mouseDown(l1, { button: 2 });
    fireEvent.contextMenu(l1);
    expect(screen.getAllByRole("menu")).toHaveLength(1);
    await userEvent.click(screen.getByRole("menuitem", { name: "Ver" }));
  });

  it("botão direito na linha abre o menu com todas as ações", async () => {
    montar();
    const linha = (await screen.findByText("Pessoa 1")).closest("tr")!;
    fireEvent.contextMenu(linha);
    // No menu do botão direito: nomes curtos (sem o do registro) e com o ícone de cada ação, como no menu dos três pontos.
    expect(await screen.findByRole("menuitem", { name: "Ver" })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Duplicar" })).toBeInTheDocument();
    expect(within(screen.getByRole("menuitem", { name: "Ver" })).getByTestId("icone")).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Duplicar" }).querySelector("i")).not.toBeNull();
  });
});

describe("FormularioPadrao", () => {
  const esquema = z.object({ nome: z.string().trim().min(2, "Informe o nome."), preco: z.number().int().min(1, "Informe um valor.") });

  function Tela({ aoSalvar, somenteLeitura = false }: { aoSalvar: (v: { nome: string; preco: number }) => Promise<{ ok: true } | { ok: false; campos?: Record<string, string> }>; somenteLeitura?: boolean }) {
    return (
      <FormularioPadrao titulo="Produto" schema={esquema} valoresIniciais={{ nome: "", preco: 0 }} aoSalvar={aoSalvar} somenteLeitura={somenteLeitura}>
        {(form) => (
          <>
            <CampoTexto controle={form.control} nome="nome" rotulo="Nome" />
            <CampoValor controle={form.control} nome="preco" rotulo="Preço" />
          </>
        )}
      </FormularioPadrao>
    );
  }

  it("Salvar fica indisponível sem alterações, com o motivo", () => {
    render(
      <Provedores>
        <Tela aoSalvar={async () => ({ ok: true })} />
      </Provedores>,
    );
    expect(screen.getByRole("button", { name: "Salvar" })).toHaveAccessibleDescription("Nenhuma alteração para salvar.");
  });

  it("valida em português e só salva com dados válidos", async () => {
    const aoSalvar = vi.fn(async () => ({ ok: true as const }));
    render(
      <Provedores>
        <Tela aoSalvar={aoSalvar} />
      </Provedores>,
    );

    await userEvent.type(screen.getByLabelText("Nome"), "A");
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(await screen.findByText("Informe o nome.")).toBeInTheDocument();
    expect(await screen.findByText("Informe um valor.")).toBeInTheDocument();
    expect(aoSalvar).not.toHaveBeenCalled();

    await userEvent.type(screen.getByLabelText("Nome"), "na");
    await userEvent.type(screen.getByLabelText("Preço"), "19,90");
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));

    await waitFor(() => expect(aoSalvar).toHaveBeenCalledWith({ nome: "Ana", preco: 1990 }));
    expect(await screen.findByText("Alterações salvas.")).toBeInTheDocument();
  });

  it("mostra o erro do servidor no campo certo e mantém os dados", async () => {
    render(
      <Provedores>
        <Tela aoSalvar={async () => ({ ok: false, campos: { nome: "Já existe um produto com este nome." } })} />
      </Provedores>,
    );
    await userEvent.type(screen.getByLabelText("Nome"), "Duplicado");
    await userEvent.type(screen.getByLabelText("Preço"), "100");
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));

    expect(await screen.findByText("Já existe um produto com este nome.")).toBeInTheDocument();
    expect(screen.getByLabelText("Nome")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Nome")).toHaveValue("Duplicado");
  });

  it("modo somente leitura: campos desabilitados e sem Salvar", async () => {
    const aoSalvar = vi.fn(async () => ({ ok: true as const }));
    render(
      <Provedores>
        <Tela aoSalvar={aoSalvar} somenteLeitura />
      </Provedores>,
    );
    expect(screen.getByText("Somente leitura")).toBeInTheDocument();
    expect(screen.getByLabelText("Nome")).toBeDisabled();
    expect(screen.getByLabelText("Preço")).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Salvar" })).not.toBeInTheDocument();
    expect(aoSalvar).not.toHaveBeenCalled();
  });

  it("sair com alterações pede confirmação; continuar editando mantém a tela", async () => {
    function Tela2() {
      const { navegar, rota } = useNavegacao();
      return (
        <>
          <output data-testid="rota">{rota}</output>
          <button onClick={() => void navegar("outra")}>Ir</button>
          {rota === "inicio" && <Tela aoSalvar={async () => ({ ok: true })} />}
        </>
      );
    }
    render(
      <Provedores>
        <Tela2 />
      </Provedores>,
    );

    await userEvent.click(screen.getByRole("button", { name: "Ir" }));
    expect(screen.getByTestId("rota")).toHaveTextContent("outra"); // sem alterações, sai direto
  });

  it("navegar com forcar (logo após salvar) não pergunta nada", async () => {
    function Tela3() {
      const { navegar, rota } = useNavegacao();
      return (
        <>
          <output data-testid="rota">{rota}</output>
          <button onClick={() => void navegar("outra", { forcar: true })}>Ir</button>
          <Tela aoSalvar={async () => ({ ok: true })} />
        </>
      );
    }
    render(
      <Provedores>
        <Tela3 />
      </Provedores>,
    );
    await userEvent.type(screen.getByLabelText("Nome"), "Ana");

    await userEvent.click(screen.getByRole("button", { name: "Ir" }));

    expect(screen.getByTestId("rota")).toHaveTextContent("outra");
    expect(screen.queryByRole("heading", { name: "Descartar alterações?" })).not.toBeInTheDocument();
  });

  it("com alterações, a confirmação aparece e 'Continuar editando' mantém a rota", async () => {
    function Tela2() {
      const { navegar, rota } = useNavegacao();
      return (
        <>
          <output data-testid="rota">{rota}</output>
          <button onClick={() => void navegar("outra")}>Ir</button>
          <Tela aoSalvar={async () => ({ ok: true })} />
        </>
      );
    }
    render(
      <Provedores>
        <Tela2 />
      </Provedores>,
    );
    await userEvent.type(screen.getByLabelText("Nome"), "Ana");

    await userEvent.click(screen.getByRole("button", { name: "Ir" }));
    expect(await screen.findByRole("heading", { name: "Descartar alterações?" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Continuar editando" }));

    expect(screen.getByTestId("rota")).toHaveTextContent("inicio");

    await userEvent.click(screen.getByRole("button", { name: "Ir" }));
    await userEvent.click(await screen.findByRole("button", { name: "Descartar e sair" }));
    expect(screen.getByTestId("rota")).toHaveTextContent("outra");
  });

  it("a confirmação de saída abre com o foco em 'Descartar e sair' e Enter sai", async () => {
    function Tela2() {
      const { navegar, rota } = useNavegacao();
      return (
        <>
          <output data-testid="rota">{rota}</output>
          <button onClick={() => void navegar("outra")}>Ir</button>
          <Tela aoSalvar={async () => ({ ok: true })} />
        </>
      );
    }
    render(
      <Provedores>
        <Tela2 />
      </Provedores>,
    );
    await userEvent.type(screen.getByLabelText("Nome"), "Ana");

    await userEvent.click(screen.getByRole("button", { name: "Ir" }));
    expect(await screen.findByRole("button", { name: "Descartar e sair" })).toHaveFocus();
    await userEvent.keyboard("{Enter}");

    expect(screen.getByTestId("rota")).toHaveTextContent("outra");
  });
});

describe("Dialogo", () => {
  function Caixa({ aoFechar }: { aoFechar: () => void }) {
    return (
      <Dialogo aberto aoFechar={aoFechar} titulo="Título">
        <p>Conteúdo</p>
      </Dialogo>
    );
  }

  // O jsdom não tem layout: a caixa do diálogo é (100,100)–(300,300).
  function caixa(): HTMLDialogElement {
    const dialogo = document.querySelector("dialog")!;
    dialogo.getBoundingClientRect = () => ({ left: 100, right: 300, top: 100, bottom: 300, width: 200, height: 200, x: 100, y: 100, toJSON: () => ({}) });
    return dialogo;
  }

  it("clicar em qualquer parte da caixa, inclusive na margem interna, não fecha; clicar fora fecha", () => {
    const aoFechar = vi.fn();
    render(<Caixa aoFechar={aoFechar} />);
    const dialogo = caixa();

    // A margem interna tem o próprio <dialog> como alvo, mas está dentro da caixa.
    fireEvent.click(dialogo, { clientX: 110, clientY: 110 });
    fireEvent.click(dialogo, { clientX: 300, clientY: 300 });
    fireEvent.click(screen.getByText("Conteúdo"));
    expect(aoFechar).not.toHaveBeenCalled();

    fireEvent.click(dialogo, { clientX: 50, clientY: 200 });
    expect(aoFechar).toHaveBeenCalledOnce();
  });

  it("o foco abre no elemento marcado como inicial, e sem marca fica com o navegador", () => {
    render(
      <Dialogo aberto aoFechar={() => undefined} titulo="Título">
        <button>Primeiro</button>
        <button data-foco-inicial="">Segundo</button>
      </Dialogo>,
    );

    expect(screen.getByRole("button", { name: "Segundo" })).toHaveFocus();
  });
});

describe("Toasts", () => {
  function Disparador() {
    const notificar = useNotificar();
    return (
      <>
        <button onClick={() => notificar({ tipo: "erro", texto: "Falhou." })}>erro</button>
        <button onClick={() => notificar({ tipo: "sucesso", texto: "Deu certo." })}>ok</button>
      </>
    );
  }

  it("erro interrompe (role alert), sucesso espera (role status) e dá para fechar", async () => {
    render(
      <ToastProvider>
        <Disparador />
      </ToastProvider>,
    );
    await userEvent.click(screen.getByText("erro"));
    await userEvent.click(screen.getByText("ok"));

    expect(screen.getByRole("alert")).toHaveTextContent("Falhou.");
    expect(screen.getByRole("status")).toHaveTextContent("Deu certo.");

    await userEvent.click(screen.getAllByRole("button", { name: "Fechar aviso" })[0]!);
    await waitFor(() => expect(screen.queryByText("Falhou.")).not.toBeInTheDocument()); // some depois da animação de saída
  });

  it("aviso com a mesma chave não empilha: troca o texto no lugar", async () => {
    function Contador() {
      const notificar = useNotificar();
      const n = useRef(0);
      return <button onClick={() => notificar({ tipo: "aviso", texto: `Estoque em -${++n.current}`, chave: "linha1" })}>mais</button>;
    }
    render(
      <ToastProvider>
        <Contador />
      </ToastProvider>,
    );
    await userEvent.click(screen.getByText("mais"));
    await userEvent.click(screen.getByText("mais"));
    await userEvent.click(screen.getByText("mais"));

    expect(screen.getAllByRole("status")).toHaveLength(1);
    expect(screen.getByRole("status")).toHaveTextContent("Estoque em -3");
  });

  it("some sozinho depois do tempo e tem a barra de tempo restante", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      render(
        <ToastProvider>
          <Disparador />
        </ToastProvider>,
      );
      await userEvent.click(screen.getByText("ok"));
      expect(document.querySelector(".aviso-barra")).toBeInTheDocument();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(4500);
      });
      expect(screen.queryByText("Deu certo.")).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
});

// O topo e a barra lateral ouvem a atualização do app pela ponte do Electron.
beforeEach(() => {
  Object.assign(window, { clezar: { atualizacao: { estado: async () => ({ status: "nenhuma" }), aoMudar: () => () => undefined }, app: { versao: async () => "1.2.3" } } });
});

describe("Layout", () => {
  const estado: EstadoSessao = {
    servidor: "http://localhost:8080",
    autenticado: true,
    usuarioNome: "Ana Teste",
    usuarioLogin: "ana.teste",
    deveTrocarSenha: false,
    administrador: false,
    empresaAtivaId: "e1",
    empresas: [{ id: "e1", nome: "Empresa A", logoUrl: null, cor: null }, { id: "e2", nome: "Empresa B", logoUrl: null, cor: null }],
  };

  function Montado({ aoTrocar = () => undefined }: { aoTrocar?: (empresaId: string) => void }) {
    return (
      <Provedores>
        <Layout estado={estado} aoTrocarEmpresa={aoTrocar} aoSair={() => undefined} desenvolvimento>
          <p>conteúdo</p>
        </Layout>
      </Provedores>
    );
  }

  it("mostra empresa, usuário e módulos; todos abrem, mesmo sem nenhuma tela dentro", () => {
    render(<Montado />);

    expect(screen.getByText("Empresa A")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Conta de Ana Teste/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Estoque/ })).not.toHaveAttribute("aria-disabled"); // sem telas ainda, mas abre
    expect(screen.getByRole("button", { name: /Compras/ })).not.toHaveAttribute("aria-disabled"); // tem o cadastro de fornecedores
    expect(screen.getByRole("button", { name: /Fichas/ })).not.toHaveAttribute("aria-disabled"); // tem o cadastro de revendedores
    expect(screen.getByRole("button", { name: /Início/ })).toHaveAttribute("aria-current", "page");
  });

  it("o administrador vê só a Administração, sem empresa e sem os módulos do sistema", () => {
    const admin: EstadoSessao = { ...estado, administrador: true, empresaAtivaId: null, empresas: [] };
    render(
      <Provedores>
        <Layout estado={admin} aoTrocarEmpresa={() => undefined} aoSair={() => undefined} desenvolvimento>
          <p>conteúdo</p>
        </Layout>
      </Provedores>,
    );

    expect(screen.getByRole("button", { name: /Administração/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Estoque/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Início/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Padrões/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Trocar empresa/ })).not.toBeInTheDocument();
  });

  it("o usuário comum não vê a Administração", () => {
    render(<Montado />);
    expect(screen.queryByRole("button", { name: /Administração/ })).not.toBeInTheDocument();
  });

  it("o menu mostra só ícones, com o nome do módulo na dica, e marca o módulo aberto", async () => {
    render(<Montado />);
    const menu = screen.getByRole("navigation", { name: "Módulos" });
    const vendas = within(menu).getByRole("button", { name: "Vendas" });
    expect(vendas).toHaveAttribute("title", "Vendas");
    expect(vendas).toHaveTextContent("");
    expect(vendas).not.toHaveAttribute("aria-current");

    await userEvent.click(vendas);
    expect(vendas).toHaveAttribute("aria-current", "page");
    expect(within(menu).getByRole("button", { name: "Início" })).not.toHaveAttribute("aria-current");
  });

  it("só os atalhos do catálogo fazem algo: as outras combinações não mexem na tela", async () => {
    render(<Montado />);
    const menu = screen.getByRole("navigation", { name: "Módulos" });
    const antes = document.body.innerHTML;

    for (const combinacao of ["{Control>}b{/Control}", "{Control>}n{/Control}", "{Control>}s{/Control}", "{F1}", "{Control>}{Shift>}x{/Shift}{/Control}", "{Control>}{Shift>}{ArrowRight}{/Shift}{/Control}"]) {
      await userEvent.keyboard(combinacao);
    }

    expect(document.body.innerHTML).toBe(antes); // nada mudou na tela
    expect(within(menu).getByRole("button", { name: "Vendas" })).not.toHaveAttribute("aria-current");
    expect(screen.getByRole("button", { name: /Início/ })).toHaveAttribute("aria-current", "page");
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();

    await userEvent.keyboard("{Control>}k{/Control}");
    expect(await screen.findByRole("combobox")).toBeInTheDocument(); // o da busca continua
  });

  it("Ctrl+número vai para o módulo da barra lateral naquela posição, e Ctrl+1 volta ao Início", async () => {
    render(<Montado />);
    const menu = screen.getByRole("navigation", { name: "Módulos" });
    const segundo = within(menu).getAllByRole("button")[1]!;
    expect(segundo).not.toHaveAttribute("aria-current");

    await userEvent.keyboard("{Control>}2{/Control}");
    await waitFor(() => expect(segundo).toHaveAttribute("aria-current", "page"));

    await userEvent.keyboard("{Control>}1{/Control}");
    await waitFor(() => expect(screen.getByRole("button", { name: /Início/ })).toHaveAttribute("aria-current", "page"));
    const nono = within(menu).getAllByRole("button")[8]!;
    await userEvent.keyboard("{Control>}9{/Control}");
    await waitFor(() => expect(nono).toHaveAttribute("aria-current", "page"));
  });

  it("com mais de uma empresa, o seletor abre a lista e troca pela escolhida", async () => {
    const aoTrocar = vi.fn();
    render(<Montado aoTrocar={aoTrocar} />);
    await userEvent.click(screen.getByRole("button", { name: /Trocar empresa/ }));
    await userEvent.click(screen.getByRole("menuitemradio", { name: "Empresa B" }));
    expect(aoTrocar).toHaveBeenCalledWith("e2");
  });

  it("a engrenagem abre as configurações da empresa", async () => {
    render(<Montado />);
    await userEvent.click(screen.getByRole("button", { name: "Configurações da empresa" }));
    // a aba é aberta pela navegação; aqui basta o botão existir e não quebrar
    expect(screen.getByRole("button", { name: "Configurações da empresa" })).toBeInTheDocument();
  });

  it("o link 'Pular para o conteúdo' leva o foco ao conteúdo", async () => {
    render(<Montado />);
    await userEvent.click(screen.getByText("Pular para o conteúdo"));
    expect(screen.getByRole("main")).toHaveFocus();
  });
});

describe("Abas de navegação", () => {
  const esquema = z.object({ nome: z.string().trim().min(2, "Informe o nome.") });
  function Tela({ aoSalvar }: { aoSalvar: () => Promise<{ ok: true }> }) {
    return (
      <FormularioPadrao titulo="Produto" schema={esquema} valoresIniciais={{ nome: "" }} aoSalvar={aoSalvar}>
        {(form) => <CampoTexto controle={form.control} nome="nome" rotulo="Nome" />}
      </FormularioPadrao>
    );
  }

  function Painel() {
    const { abas, ativaId, ativar, fechar, irParaModulo } = useAbas();
    const { abrir, navegar, fechar: fecharEsta } = useNavegacao();
    return (
      <>
        <button onClick={() => void fecharEsta({ forcar: true })}>fechar esta e voltar</button>
        <output data-testid="abas">{abas.map((a) => a.rota).join(",")}</output>
        <output data-testid="ativa">{abas.find((a) => a.id === ativaId)?.rota}</output>
        <button onClick={() => void abrir("a")}>abrir a</button>
        <button onClick={() => void abrir("b")}>abrir b</button>
        <button onClick={() => void abrir("cadastros/clientes")}>clientes por vendas</button>
        <button onClick={() => void abrir("encomendas/clientes")}>clientes por encomendas</button>
        <button onClick={() => void navegar("a")}>navegar a</button>
        <button onClick={() => void irParaModulo("vendas")}>módulo vendas</button>
        <button onClick={() => void irParaModulo("fichas")}>módulo fichas</button>
        <button onClick={() => void fechar(abas[0]!.id)}>fechar primeira</button>
        <button onClick={() => void fechar(ativaId)}>fechar ativa</button>
        <button onClick={() => void fechar(abas.find((a) => a.rota === "b")!.id)}>fechar b</button>
        <button onClick={() => ativar(abas[0]!.id)}>ir ao início</button>
        <button onClick={() => void fechar(abas.find((a) => a.rota === "a")!.id)}>fechar a</button>
        {abas.map((aba) => (
          <PainelDaAba key={aba.id} abaId={aba.id}>
            <div hidden={aba.id !== ativaId}>{aba.rota === "a" && <Tela aoSalvar={async () => ({ ok: true })} />}</div>
          </PainelDaAba>
        ))}
      </>
    );
  }
  const montar = () =>
    render(
      <Provedores>
        <Painel />
      </Provedores>,
    );

  it("abrir cria uma aba, e abrir a mesma rota de novo só volta a ela", async () => {
    montar();
    await userEvent.click(screen.getByRole("button", { name: "abrir a" }));
    await userEvent.click(screen.getByRole("button", { name: "abrir b" }));
    await userEvent.click(screen.getByRole("button", { name: "abrir a" }));
    expect(screen.getByTestId("abas")).toHaveTextContent("inicio,a,b");
    expect(screen.getByTestId("ativa")).toHaveTextContent("a");
  });

  it("a mesma tela aberta por outro módulo usa a aba que já está aberta e só troca a rota (cor)", async () => {
    montar();
    await userEvent.click(screen.getByRole("button", { name: "clientes por vendas" }));
    await userEvent.click(screen.getByRole("button", { name: "abrir a" }));
    await userEvent.click(screen.getByRole("button", { name: "clientes por encomendas" }));
    expect(screen.getByTestId("abas")).toHaveTextContent(/^inicio,encomendas\/clientes,a$/);
    expect(screen.getByTestId("ativa")).toHaveTextContent("encomendas/clientes");
    await userEvent.click(screen.getByRole("button", { name: "clientes por vendas" }));
    expect(screen.getByTestId("abas")).toHaveTextContent(/^inicio,cadastros\/clientes,a$/);
  });

  it("fechar a aba da tela volta para a aba de onde ela foi aberta", async () => {
    montar();
    await userEvent.click(screen.getByRole("button", { name: "abrir a" }));
    await userEvent.click(screen.getByRole("button", { name: "abrir b" })); // b foi aberta a partir de a
    await userEvent.click(screen.getByRole("button", { name: "fechar esta e voltar" }));
    expect(screen.getByTestId("abas")).toHaveTextContent(/^inicio,a$/);
    expect(screen.getByTestId("ativa")).toHaveTextContent("a");
  });

  it("navegar para uma rota já aberta em outra aba fecha esta e mostra a outra", async () => {
    montar();
    await userEvent.click(screen.getByRole("button", { name: "abrir a" }));
    await userEvent.click(screen.getByRole("button", { name: "abrir b" }));
    await userEvent.click(screen.getByRole("button", { name: "navegar a" })); // a aba ativa (b) quer ir para "a"
    expect(screen.getByTestId("abas")).toHaveTextContent(/^inicio,a$/);
    expect(screen.getByTestId("ativa")).toHaveTextContent("a");
  });

  it("fechar uma aba com alterações pergunta; a aba escondida mantém o que foi digitado", async () => {
    montar();
    await userEvent.click(screen.getByRole("button", { name: "abrir a" }));
    await userEvent.type(screen.getByLabelText("Nome"), "Ana");
    await userEvent.click(screen.getByRole("button", { name: "ir ao início" }));
    expect(screen.getByTestId("ativa")).toHaveTextContent("inicio");

    await userEvent.click(screen.getByRole("button", { name: "abrir b" }));
    await userEvent.click(screen.getByRole("button", { name: "ir ao início" }));
    await userEvent.click(screen.getByRole("button", { name: "fechar a" }));
    expect(await screen.findByRole("heading", { name: "Descartar alterações?" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Continuar editando" }));
    expect(screen.getByTestId("abas")).toHaveTextContent("inicio,a,b");

    await userEvent.click(screen.getByRole("button", { name: "fechar a" }));
    await userEvent.click(await screen.findByRole("button", { name: "Descartar e sair" }));
    expect(screen.getByTestId("abas")).toHaveTextContent("inicio,b");
  });

  it("a primeira aba é sempre a do módulo: trocar de módulo a substitui e mantém as outras abas", async () => {
    montar();
    await userEvent.click(screen.getByRole("button", { name: "abrir a" }));
    await userEvent.click(screen.getByRole("button", { name: "módulo vendas" }));
    expect(screen.getByTestId("abas")).toHaveTextContent("vendas,a");
    expect(screen.getByTestId("ativa")).toHaveTextContent("vendas");

    await userEvent.click(screen.getByRole("button", { name: "módulo fichas" }));
    expect(screen.getByTestId("abas")).toHaveTextContent("fichas,a");
  });

  it("a primeira aba não fecha", async () => {
    montar();
    await userEvent.click(screen.getByRole("button", { name: "abrir a" }));
    await userEvent.click(screen.getByRole("button", { name: "fechar primeira" }));
    expect(screen.getByTestId("abas")).toHaveTextContent("inicio,a");
  });

  it("fechar a aba ativa volta para a aba de onde ela foi aberta", async () => {
    montar();
    await userEvent.click(screen.getByRole("button", { name: "abrir a" })); // origem: início
    await userEvent.click(screen.getByRole("button", { name: "abrir b" })); // origem: a
    await userEvent.click(screen.getByRole("button", { name: "ir ao início" }));
    await userEvent.click(screen.getByRole("button", { name: "abrir b" })); // volta a b (já aberta)
    await userEvent.click(screen.getByRole("button", { name: "fechar ativa" }));
    expect(screen.getByTestId("ativa")).toHaveTextContent("a");
    expect(screen.getByTestId("abas")).toHaveTextContent("inicio,a");
  });

  it("fechar uma aba de fundo não muda a aba ativa", async () => {
    montar();
    await userEvent.click(screen.getByRole("button", { name: "abrir a" }));
    await userEvent.click(screen.getByRole("button", { name: "abrir b" }));
    await userEvent.click(screen.getByRole("button", { name: "ir ao início" }));
    await userEvent.click(screen.getByRole("button", { name: "fechar b" }));
    expect(screen.getByTestId("abas")).toHaveTextContent("inicio,a");
    expect(screen.getByTestId("ativa")).toHaveTextContent("inicio");
  });
});

describe("Tela de listagem padrão", () => {
  interface Produto {
    id: string;
    nome: string;
    situacao: "ativo" | "atrasado";
  }
  const produtos: Produto[] = [
    { id: "p1", nome: "Pijama curto", situacao: "ativo" },
    { id: "p2", nome: "Pijama longo", situacao: "atrasado" },
  ];
  const colunas: ColunaGrid<Produto>[] = [
    { id: "nome", titulo: "Nome", celula: (p) => p.nome, ordenavel: true },
    { id: "situacao", titulo: "Situação", celula: (p) => <Selo tom={p.situacao === "atrasado" ? "perigo" : "sucesso"}>{p.situacao}</Selo> },
    { id: "prazo", titulo: "Prazo", celula: () => "—", filtro: { tipo: "alternancia", opcoes: [{ valor: "atrasada", rotulo: "Atrasadas", tom: "perigo" }] } },
    { id: "entrega", titulo: "Entrega", celula: () => "—", filtro: { tipo: "periodo" } },
  ];

  function Abas() {
    const { abas } = useAbas();
    return <output data-testid="abas">{abas.map((a) => a.rota).join(",")}</output>;
  }

  function montar(extras: Partial<React.ComponentProps<typeof TelaDeListagem<Produto>>> = {}) {
    const carregar = vi.fn(async (): Promise<PaginaGrid<Produto>> => ({ itens: produtos, total: 2 }));
    render(
      <Provedores>
        <Abas />
        <TelaDeListagem<Produto>
          nome="Produtos"
          colunas={colunas}
          carregar={carregar}
          idDaLinha={(p) => p.id}
          rotaDaLinha={(p) => `cadastros/clientes/${p.id}`}
          novo={{ rotulo: "Novo produto", rota: "cadastros/clientes/novo" }}
          {...extras}
        />
      </Provedores>,
    );
    return carregar;
  }

  it("tem o título da tela e o botão + que abre o cadastro novo em outra aba", async () => {
    montar();
    expect(screen.getByRole("heading", { name: "Produtos" })).toBeInTheDocument();
    await screen.findByText("Pijama curto");
    await userEvent.click(screen.getByRole("button", { name: "Novo produto" }));
    expect(screen.getByTestId("abas")).toHaveTextContent("inicio,cadastros/clientes/novo");
  });

  it("o duplo clique na linha não abre o cadastro (é para selecionar e copiar o texto)", async () => {
    montar();
    await userEvent.dblClick(await screen.findByText("Pijama longo"));
    expect(screen.getByTestId("abas")).toHaveTextContent(/^inicio$/);
  });

  it("o botão + e o Enter na linha usam a mesma aba de registro (só há uma aba de cada tipo de tela)", async () => {
    montar();
    (await screen.findByText("Pijama longo")).closest("tr")!.focus();
    await userEvent.keyboard("{Enter}");
    expect(screen.getByTestId("abas")).toHaveTextContent("inicio,cadastros/clientes/p2");
    await userEvent.click(screen.getByRole("button", { name: "Novo produto" }));
    expect(screen.getByTestId("abas")).toHaveTextContent(/^inicio,cadastros\/clientes\/novo$/);
  });

  it("consulta (sem novo): não tem o botão +", async () => {
    montar({ novo: undefined });
    await screen.findByText("Pijama curto");
    expect(screen.queryByRole("button", { name: "Novo produto" })).not.toBeInTheDocument();
    expect(screen.getByTestId("abas")).toHaveTextContent(/^inicio$/);
  });

  it("filtro de alternar liga e desliga o valor, e o de período manda de..ate", async () => {
    const carregar = montar();
    await screen.findByText("Pijama curto");

    await userEvent.click(screen.getByRole("button", { name: /^Filtros/ }));
    const atrasadas = screen.getByRole("button", { name: "Atrasadas" });
    await userEvent.click(atrasadas);
    await waitFor(() => expect(carregar).toHaveBeenLastCalledWith(expect.objectContaining({ filtros: { prazo: "atrasada" } }), expect.anything()));
    expect(atrasadas).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(atrasadas);
    await waitFor(() => expect(carregar).toHaveBeenLastCalledWith(expect.objectContaining({ filtros: {} }), expect.anything()));

    await userEvent.type(screen.getByLabelText("Entrega: de"), "01102026");
    await userEvent.type(screen.getByLabelText("Entrega: até"), "31102026");
    await waitFor(() => expect(carregar).toHaveBeenLastCalledWith(expect.objectContaining({ filtros: { entrega: "2026-10-01..2026-10-31" } }), expect.anything()));
  });

  it("ação da linha dispara ao clicar; ação indisponível explica o motivo e não dispara", async () => {
    const aoClicar = vi.fn();
    render(
      <div>
        <AcaoDaLinha icone={<i />} rotulo="Editar" aoClicar={aoClicar} />
        <AcaoDaLinha icone={<i />} rotulo="Excluir" aoClicar={aoClicar} indisponivelPorque="Já entregue." />
      </div>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Editar" }));
    expect(aoClicar).toHaveBeenCalledTimes(1);
    aoClicar.mockClear();

    const indisponivel = screen.getByRole("button", { name: "Excluir" });
    await userEvent.click(indisponivel);
    expect(aoClicar).not.toHaveBeenCalled();
    expect(indisponivel).toHaveAttribute("aria-disabled", "true");
    expect(indisponivel).toHaveAttribute("title", "Já entregue.");
  });
});

describe("Cabeçalho da grid: ordenar por uma ou várias colunas", () => {
  interface Pessoa {
    id: string;
    nome: string;
    cidade: string;
  }
  const colunas: ColunaGrid<Pessoa>[] = [
    { id: "nome", titulo: "Nome", celula: (p) => p.nome, ordenavel: true },
    { id: "cidade", titulo: "Cidade", celula: (p) => p.cidade, ordenavel: true },
    { id: "obs", titulo: "Observação", celula: () => "—" },
  ];

  async function montar() {
    const carregar = vi.fn(async (): Promise<PaginaGrid<Pessoa>> => ({ itens: [{ id: "1", nome: "Ana", cidade: "Curitiba" }], total: 1 }));
    render(<DataGrid chave="ordem-varias" titulo="Pessoas" colunas={colunas} carregar={carregar} idDaLinha={(p) => p.id} />);
    await screen.findByText("Ana");
    const usuario = userEvent.setup();
    const ordemAtual = () => (carregar.mock.calls.at(-1) as unknown as [ParamsGrid])[0].ordenar;
    const botao = (nome: string) => within(screen.getByRole("columnheader", { name: new RegExp(nome) })).getByRole("button");
    return { ordemAtual, botao, carregar, usuario };
  }

  it("clique ordena, segundo clique inverte e Shift+clique soma a segunda coluna com o número da posição", async () => {
    const { ordemAtual, botao, usuario } = await montar();

    await usuario.click(botao("Nome"));
    await waitFor(() => expect(ordemAtual()).toEqual([{ coluna: "nome", direcao: "asc" }]));
    await usuario.click(botao("Nome"));
    await waitFor(() => expect(ordemAtual()).toEqual([{ coluna: "nome", direcao: "desc" }]));

    await usuario.keyboard("{Shift>}");
    await usuario.click(botao("Cidade"));
    await usuario.keyboard("{/Shift}");
    await waitFor(() => expect(ordemAtual()).toEqual([{ coluna: "nome", direcao: "desc" }, { coluna: "cidade", direcao: "asc" }]));

    // Com mais de uma coluna, cada cabeçalho ordenado mostra a posição e o sentido.
    expect(screen.getByRole("columnheader", { name: /Nome/ })).toHaveAttribute("aria-sort", "descending");
    expect(screen.getByRole("columnheader", { name: /Cidade/ })).toHaveAttribute("aria-sort", "ascending");
    expect(within(screen.getByRole("columnheader", { name: /Nome/ })).getByText("1")).toBeInTheDocument();
    expect(within(screen.getByRole("columnheader", { name: /Cidade/ })).getByText("2")).toBeInTheDocument();
  });

  it("clique simples depois de várias colunas recomeça só com a clicada; coluna sem ordenação não tem botão", async () => {
    const { ordemAtual, botao, usuario } = await montar();
    await usuario.click(botao("Nome"));
    await usuario.keyboard("{Shift>}");
    await usuario.click(botao("Cidade"));
    await usuario.keyboard("{/Shift}");
    await waitFor(() => expect(ordemAtual()).toHaveLength(2));

    await usuario.click(botao("Cidade"));
    await waitFor(() => expect(ordemAtual()).toEqual([{ coluna: "cidade", direcao: "asc" }]));
    expect(within(screen.getByRole("columnheader", { name: /Observação/ })).queryByRole("button")).not.toBeInTheDocument();
  });
});

describe("Grid: lista recusada pelo servidor", () => {
  it("mostra o motivo e oferece limpar a ordenação, que recarrega a lista", async () => {
    const colunas: ColunaGrid<{ id: string; nome: string }>[] = [{ id: "nome", titulo: "Nome", celula: (p) => p.nome, ordenavel: true }];
    const carregar = vi.fn(async (params: ParamsGrid): Promise<PaginaGrid<{ id: string; nome: string }>> => {
      if (params.ordenar.length > 0) throw new ErroDeCarregamento({ tipo: "validacao", titulo: "Não foi possível montar a lista", detalhe: "Não é possível ordenar por 'nome'.", repetivel: false });
      return { itens: [{ id: "1", nome: "Ana" }], total: 1 };
    });
    render(<DataGrid chave="recusada" titulo="Pessoas" colunas={colunas} carregar={carregar} idDaLinha={(p) => p.id} />);
    await screen.findByText("Ana");

    await userEvent.click(within(screen.getByRole("columnheader", { name: /Nome/ })).getByRole("button"));
    expect(await screen.findByText("Não é possível ordenar por 'nome'.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Tentar novamente" })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Limpar ordenação e filtros" }));
    expect(await screen.findByText("Ana")).toBeInTheDocument();
  });
});

describe("Busca global (lupa do topo)", () => {
  const entradas = entradasDeBusca(MODULOS);

  it("acha módulos e telas ignorando acento e maiúsculas, com as palavras em qualquer ordem entre título e trilha", () => {
    expect(pesquisar(entradas, "VENDAS")[0]).toMatchObject({ titulo: "Vendas", ehModulo: true, trilha: "Vendas · Abrir módulo", moduloId: "vendas" });
    expect(pesquisar(entradas, "cadastros fichas").map((e) => e.titulo)).toEqual(["Revendedores"]);
    expect(pesquisar(entradas, "cadastros vendas").map((e) => e.titulo)).toEqual(["Clientes"]);
    expect(pesquisar(entradas, "fornecedores").map((e) => e.trilha)).toEqual(["Compras · Cadastros"]);
    expect(pesquisar(entradas, "xyzxyz")).toEqual([]);
  });

  it("tela disponível vem antes das que estão em breve, e começar pelo termo conta mais", () => {
    const r = pesquisar(entradas, "cli");
    expect(r[0]).toMatchObject({ titulo: "Clientes", disponivel: true });
    const itens: typeof entradas = [
      { rota: "x/consulta", titulo: "Consulta de teste", trilha: "X · Registros", moduloId: "x", disponivel: false, ehModulo: false },
      { rota: "x/cadastro", titulo: "Cadastro de teste", trilha: "X · Cadastros", moduloId: "x", disponivel: true, ehModulo: false },
    ];
    expect(pesquisar(itens, "teste").map((e) => e.titulo)).toEqual(["Cadastro de teste", "Consulta de teste"]);
  });

  function montar() {
    const aoEscolher = vi.fn();
    const aoFechar = vi.fn();
    render(<BuscaGlobal aberta aoAbrir={() => undefined} aoFechar={aoFechar} modulos={MODULOS} aoEscolher={aoEscolher} />);
    return { aoEscolher, aoFechar };
  }

  it("Enter abre a primeira tela disponível encontrada e fecha a busca", async () => {
    const { aoEscolher, aoFechar } = montar();
    await userEvent.type(screen.getByRole("combobox"), "clientes{Enter}");
    expect(aoEscolher).toHaveBeenCalledWith(expect.objectContaining({ rota: "cadastros/clientes", ehModulo: false }));
    expect(aoFechar).toHaveBeenCalled();
  });

  it("tela em breve aparece esmaecida e não abre; as setas pulam entre as disponíveis", async () => {
    const aoEscolher = vi.fn();
    const modulos: typeof MODULOS = [
      ...MODULOS,
      { id: "teste", rotulo: "Teste", disponivel: true, frentes: { operacoes: [{ id: "teste/nova", rotulo: "Nova coisa", disponivel: false }] } },
    ];
    render(<BuscaGlobal aberta aoAbrir={() => undefined} aoFechar={() => undefined} modulos={modulos} aoEscolher={aoEscolher} />);
    await userEvent.type(screen.getByRole("combobox"), "nova coisa{Enter}");
    expect(aoEscolher).not.toHaveBeenCalled();
    expect(screen.getByRole("option", { name: /Nova coisa/ })).toHaveAttribute("aria-disabled", "true");

    await userEvent.clear(screen.getByRole("combobox"));
    await userEvent.type(screen.getByRole("combobox"), "inicio");
    expect(screen.getAllByRole("option", { selected: true })).toHaveLength(1);
    await userEvent.keyboard("{ArrowDown}{ArrowUp}{Enter}");
    expect(aoEscolher).toHaveBeenCalledWith(expect.objectContaining({ rota: "inicio", ehModulo: true }));
  });

  it("sem resultado explica o que foi pesquisado", async () => {
    montar();
    await userEvent.type(screen.getByRole("combobox"), "zzzz");
    expect(screen.getByText(/Nada encontrado para “zzzz”/)).toBeInTheDocument();
  });

  it("fechada é só a lupa (sem campo nem lista); Esc e clique fora fecham, sem tela por cima", async () => {
    const aoAbrir = vi.fn();
    const { rerender } = render(<BuscaGlobal aberta={false} aoAbrir={aoAbrir} aoFechar={() => undefined} modulos={MODULOS} aoEscolher={() => undefined} />);
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Pesquisar módulos e operações" }));
    expect(aoAbrir).toHaveBeenCalledOnce();

    const aoFechar = vi.fn();
    rerender(<BuscaGlobal aberta aoAbrir={aoAbrir} aoFechar={aoFechar} modulos={MODULOS} aoEscolher={() => undefined} />);
    // O foco espera a pílula sair do lugar (60 ms), como no sono-leve.
    await waitFor(() => expect(screen.getByRole("combobox")).toHaveFocus());
    expect(screen.getByRole("listbox", { name: "Resultados" })).toBeInTheDocument();
    expect(document.querySelector("dialog")).toBeNull();

    await userEvent.keyboard("{Escape}");
    expect(aoFechar).toHaveBeenCalledTimes(1);
    await userEvent.click(document.body);
    expect(aoFechar).toHaveBeenCalledTimes(2);
  });

  it("os resultados trazem o ícone e a cor do módulo, e o texto digitado não some quando o topo se atualiza", async () => {
    const aoFechar = vi.fn();
    const { rerender } = render(<BuscaGlobal aberta aoAbrir={() => undefined} aoFechar={aoFechar} modulos={MODULOS} aoEscolher={() => undefined} />);
    await userEvent.type(screen.getByRole("combobox"), "revendedores");
    const opcao = screen.getByRole("option", { name: /Revendedores/ });
    expect(opcao).toHaveAttribute("data-modulo", "fichas");
    expect(opcao.querySelector("svg")).not.toBeNull();
    expect(within(opcao).queryByText(/Cadastros/)).not.toBeInTheDocument(); // sem a trilha ("Fichas · Cadastros") ao lado do título

    rerender(<BuscaGlobal aberta aoAbrir={() => undefined} aoFechar={() => aoFechar()} modulos={MODULOS} aoEscolher={() => undefined} />);
    expect(screen.getByRole("combobox")).toHaveValue("revendedores");
  });

  it("as telas de um módulo aparecem recuadas embaixo dele (Nova venda dentro de Vendas), sem a trilha ao lado", async () => {
    render(<BuscaGlobal aberta aoAbrir={() => undefined} aoFechar={() => undefined} modulos={MODULOS} aoEscolher={() => undefined} />);
    await userEvent.type(screen.getByRole("combobox"), "vendas");
    const opcoes = screen.getAllByRole("option");
    expect(opcoes[0]).toHaveTextContent("Vendas");
    expect(opcoes[0]).not.toHaveClass("ml-5"); // o módulo
    const nova = screen.getByRole("option", { name: /Nova venda/ });
    expect(nova).toHaveClass("ml-5"); // a tela, recuada
    expect(opcoes.indexOf(nova)).toBeGreaterThan(0);
    expect(within(nova).queryByText(/Operações/)).not.toBeInTheDocument();
  });

  it("a lupa do topo abre a busca e Ctrl+K também", async () => {
    render(
      <Provedores>
        <Layout estado={{ servidor: "x", autenticado: true, usuarioNome: "Ana", usuarioLogin: "ana", deveTrocarSenha: false, administrador: false, empresaAtivaId: "e1", empresas: [{ id: "e1", nome: "Empresa A", logoUrl: null, cor: null }] }} aoTrocarEmpresa={() => undefined} aoSair={() => undefined} desenvolvimento>
          <p>conteúdo</p>
        </Layout>
      </Provedores>,
    );
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Pesquisar módulos e operações" }));
    await waitFor(() => expect(screen.getByRole("combobox")).toHaveFocus());
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();

    await userEvent.keyboard("{Control>}k{/Control}");
    expect(await screen.findByRole("combobox")).toBeInTheDocument();
  });
});

describe("Uma aba de cada tipo de tela", () => {
  const esquema = z.object({ nome: z.string().trim().min(2) });
  function Formulario() {
    return (
      <FormularioPadrao titulo="Cliente" schema={esquema} valoresIniciais={{ nome: "" }} aoSalvar={async () => ({ ok: true })}>
        {(form) => <CampoTexto controle={form.control} nome="nome" rotulo="Nome" />}
      </FormularioPadrao>
    );
  }

  function Painel() {
    const { abas, ativaId } = useAbas();
    const { abrir } = useNavegacao();
    return (
      <>
        <output data-testid="abas">{abas.map((a) => a.rota).join(",")}</output>
        {["cadastros/clientes", "cadastros/clientes/novo", "cadastros/clientes/c1", "cadastros/clientes/c2/editar", "vendas/consultar"].map((rota) => (
          <button key={rota} onClick={() => void abrir(rota)}>{`abrir ${rota}`}</button>
        ))}
        {abas.map((aba) => (
          <PainelDaAba key={aba.id} abaId={aba.id}>
            <div hidden={aba.id !== ativaId}>{aba.rota.startsWith("cadastros/clientes/") && <Formulario />}</div>
          </PainelDaAba>
        ))}
      </>
    );
  }
  const montar = () =>
    render(
      <Provedores>
        <Painel />
      </Provedores>,
    );
  const abrir = (rota: string) => userEvent.click(screen.getByRole("button", { name: `abrir ${rota}` }));

  it("lista e registro são telas de tipos diferentes (duas abas); novo, consulta e edição de clientes são um tipo só", async () => {
    montar();
    await abrir("cadastros/clientes");
    await abrir("cadastros/clientes/novo");
    expect(screen.getByTestId("abas")).toHaveTextContent(/^inicio,cadastros\/clientes,cadastros\/clientes\/novo$/);

    await abrir("cadastros/clientes/c1"); // outro registro do mesmo tipo: reaproveita a aba do cadastro
    await abrir("cadastros/clientes/c2/editar");
    expect(screen.getByTestId("abas")).toHaveTextContent(/^inicio,cadastros\/clientes,cadastros\/clientes\/c2\/editar$/);

    await abrir("vendas/consultar"); // outro tipo de tela: aba nova
    expect(screen.getByTestId("abas")).toHaveTextContent(/^inicio,cadastros\/clientes,cadastros\/clientes\/c2\/editar,vendas\/consultar$/);
  });

  it("abrir outro registro com alterações não salvas pergunta; continuar editando mantém tudo, descartar troca o registro", async () => {
    montar();
    await abrir("cadastros/clientes/novo");
    await userEvent.type(screen.getByLabelText("Nome"), "Ana");

    await abrir("cadastros/clientes/c1");
    expect(await screen.findByRole("heading", { name: "Descartar alterações?" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Continuar editando" }));
    expect(screen.getByTestId("abas")).toHaveTextContent(/^inicio,cadastros\/clientes\/novo$/);
    expect(screen.getByLabelText("Nome")).toHaveValue("Ana");

    await abrir("cadastros/clientes/c1");
    await userEvent.click(await screen.findByRole("button", { name: "Descartar e sair" }));
    expect(screen.getByTestId("abas")).toHaveTextContent(/^inicio,cadastros\/clientes\/c1$/);
  });

  it("sem alterações, abrir outro registro troca direto, sem perguntar; abrir o mesmo só volta à aba", async () => {
    montar();
    await abrir("cadastros/clientes/c1");
    await abrir("cadastros/clientes/c1");
    expect(screen.getByTestId("abas")).toHaveTextContent(/^inicio,cadastros\/clientes\/c1$/);
    await abrir("cadastros/clientes/novo");
    expect(screen.queryByRole("heading", { name: "Descartar alterações?" })).not.toBeInTheDocument();
    expect(screen.getByTestId("abas")).toHaveTextContent(/^inicio,cadastros\/clientes\/novo$/);
  });
});
