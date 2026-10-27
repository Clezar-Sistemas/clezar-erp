import { useState } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Cartao } from "@/components/ui/cartao";
import { Carregando, EstadoErro, EstadoVazio } from "@/components/Estados";
import { useNotificar } from "@/components/Toasts";
import { DataGrid } from "@/grid/DataGrid";
import type { ColunaGrid } from "@/grid/logica";
import { formatarCentavos } from "@/entradas/dinheiro";
import { CampoQuantidades, CampoTexto, CampoValor } from "@/form/campos";
import { FormularioPadrao } from "@/form/FormularioPadrao";
import { carregarDoServidor } from "@/grid/servidor";
import { clienteApi } from "@/lib/api";
import { classificarResposta } from "@/lib/erros";
import { SeletorDeCliente } from "@/clientes/SeletorDeCliente";
import type { ClienteResumo } from "@/clientes/api";
import { CLIENTES, listarClientes, type ClienteExemplo } from "./exemploDados";

const COLUNAS: ColunaGrid<ClienteExemplo>[] = [
  { id: "nome", titulo: "Nome", celula: (c) => c.nome, ordenavel: true, filtro: { tipo: "texto" } },
  { id: "cidade", titulo: "Cidade", celula: (c) => c.cidade, ordenavel: true },
  {
    id: "tipo",
    titulo: "Tipo",
    celula: (c) => (c.tipo === "atacado" ? "Atacado" : "Varejo"),
    filtro: { tipo: "selecao", opcoes: [{ valor: "varejo", rotulo: "Varejo" }, { valor: "atacado", rotulo: "Atacado" }] },
  },
  { id: "saldo", titulo: "Saldo", celula: (c) => formatarCentavos(c.saldoEmCentavos), ordenavel: true, alinharDireita: true },
];

type EmpresaDaApi = { id: string; nome: string; ativa: boolean };

// Colunas com os mesmos nomes que o servidor publica para ordenar e filtrar (ver AdministracaoService).
const COLUNAS_EMPRESAS: ColunaGrid<EmpresaDaApi>[] = [
  { id: "nome", titulo: "Empresa", celula: (e) => e.nome, ordenavel: true, filtro: { tipo: "texto" } },
  {
    id: "ativa",
    titulo: "Situação",
    celula: (e) => (e.ativa ? "Ativa" : "Inativa"),
    filtro: { tipo: "selecao", opcoes: [{ valor: "true", rotulo: "Ativas" }, { valor: "false", rotulo: "Inativas" }] },
  },
];

const carregarEmpresas = carregarDoServidor<EmpresaDaApi>((query) => clienteApi().GET("/api/admin/empresas", { params: { query } }));

const TAMANHOS = ["P", "M", "G", "GG"];

const esquema = z.object({
  nome: z.string().trim().min(2, "Informe o nome (mínimo 2 letras)."),
  preco: z.number().int().min(1, "Informe um valor maior que zero."),
  quantidades: z.record(z.string(), z.number()).refine((q) => Object.values(q).some((n) => n > 0), "Informe ao menos uma quantidade."),
});

/** Tela-modelo (só no ambiente de desenvolvimento): mostra cada padrão funcionando junto. */
export function ExemploPadroes() {
  const notificar = useNotificar();
  const [somenteLeitura, setSomenteLeitura] = useState(false);
  const [falhar, setFalhar] = useState(false);
  const [clienteEscolhido, setClienteEscolhido] = useState<ClienteResumo | null>(null);

  return (
    <div className="flex flex-col gap-10">
      <header>
        <h1 className="text-xl font-semibold">Padrões (exemplo)</h1>
        <p className="text-sm text-suave">Esta tela só existe em desenvolvimento. Os módulos reais usam os mesmos componentes.</p>
      </header>

      <section aria-labelledby="sec-grid" className="flex flex-col gap-3">
        <h2 id="sec-grid" className="text-lg font-semibold">
          Grid
        </h2>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={falhar} onChange={(e) => setFalhar(e.target.checked)} />
          Simular servidor fora do ar
        </label>
        <DataGrid
          key={String(falhar)}
          chave="exemplo-clientes"
          titulo="Clientes"
          colunas={COLUNAS}
          carregar={(params, sinal) => listarClientes(params, sinal, falhar)}
          idDaLinha={(c) => c.id}
          aoAbrir={(c) => notificar({ tipo: "info", texto: `Abrir ${c.nome} (de ${CLIENTES.length} clientes)` })}
        />
      </section>

      <section aria-labelledby="sec-api" className="flex flex-col gap-3">
        <h2 id="sec-api" className="text-lg font-semibold">
          Grid ligada à API real
        </h2>
        <p className="text-sm text-suave">Lista as empresas pelo contrato comum de listagem. Só o administrador global tem acesso; outros usuários veem o estado de "sem permissão".</p>
        <DataGrid
          chave="exemplo-empresas-api"
          titulo="Empresas"
          colunas={COLUNAS_EMPRESAS}
          carregar={carregarEmpresas}
          idDaLinha={(e) => e.id}
          mensagemVazia="Nenhuma empresa cadastrada."
        />
      </section>

      <section aria-labelledby="sec-seletor" className="flex flex-col gap-3">
        <h2 id="sec-seletor" className="text-lg font-semibold">
          Seletor rápido de cliente
        </h2>
        <p className="text-sm text-suave">Busca na API real (só clientes ativos). Sem resultado, oferece cadastrar na hora.</p>
        <div className="max-w-md">
          <SeletorDeCliente valor={clienteEscolhido} aoEscolher={setClienteEscolhido} permitirCadastro />
        </div>
      </section>

      <section aria-labelledby="sec-form" className="flex flex-col gap-3">
        <h2 id="sec-form" className="text-lg font-semibold">
          Formulário
        </h2>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={somenteLeitura} onChange={(e) => setSomenteLeitura(e.target.checked)} />
          Modo somente leitura (consulta)
        </label>
        <FormularioPadrao
          titulo="Produto de exemplo"
          schema={esquema}
          valoresIniciais={{ nome: "", preco: 0, quantidades: {} }}
          somenteLeitura={somenteLeitura}
          aoSalvar={async (valores) => {
            await new Promise((r) => setTimeout(r, 400));
            if (valores.nome.toLowerCase() === "duplicado") {
              return { ok: false, campos: { nome: "Já existe um produto com este nome." } };
            }
            return { ok: true };
          }}
        >
          {(form) => (
            <>
              <CampoTexto controle={form.control} nome="nome" rotulo="Nome" ajuda='Digite "duplicado" para ver um erro vindo do servidor.' />
              <CampoValor controle={form.control} nome="preco" rotulo="Preço de venda" ajuda="Digite só os números: 1234 vira R$ 12,34." />
              <CampoQuantidades controle={form.control} nome="quantidades" rotulo="Quantidade inicial" tamanhos={TAMANHOS} desabilitados={["GG"]} />
            </>
          )}
        </FormularioPadrao>
      </section>

      <section aria-labelledby="sec-estados" className="flex flex-col gap-3">
        <h2 id="sec-estados" className="text-lg font-semibold">
          Estados e avisos
        </h2>
        <div className="flex flex-wrap gap-2">
          <Button variante="contorno" onClick={() => notificar({ tipo: "sucesso", texto: "Venda registrada." })}>
            Aviso de sucesso
          </Button>
          <Button variante="contorno" onClick={() => notificar({ tipo: "info", texto: "Sincronizando o catálogo." })}>
            Informação
          </Button>
          <Button variante="contorno" onClick={() => notificar({ tipo: "aviso", texto: "Estoque abaixo do mínimo em 3 produtos." })}>
            Aviso
          </Button>
          <Button variante="contorno" onClick={() => notificar({ tipo: "erro", texto: "Não foi possível salvar a venda." })}>
            Erro
          </Button>
          <Button motivoDesabilitado="Registre ao menos um item antes de fechar a venda.">Fechar venda</Button>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <Cartao className="max-w-none p-0">
            <Carregando rotulo="Carregando exemplo" linhas={3} />
          </Cartao>
          <Cartao className="max-w-none p-0">
            <EstadoVazio titulo="Nenhuma venda hoje" descricao="As vendas registradas aparecem aqui." acao={<Button variante="contorno">Nova venda</Button>} />
          </Cartao>
          <Cartao className="max-w-none p-0">
            <EstadoErro erro={classificarResposta(503, { title: "Não foi possível conectar ao servidor." })} aoTentarNovamente={() => notificar({ tipo: "info", texto: "Tentando de novo..." })} />
          </Cartao>
          <Cartao className="max-w-none p-0">
            <EstadoErro erro={classificarResposta(403)} />
          </Cartao>
          <Cartao className="max-w-none p-0">
            <EstadoErro erro={classificarResposta(500, { traceId: "00-4bf92f3577b34da6a3ce929d0e0e4736-00" })} aoTentarNovamente={() => undefined} />
          </Cartao>
        </div>
      </section>
    </div>
  );
}
