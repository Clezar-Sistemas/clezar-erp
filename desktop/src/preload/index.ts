import { contextBridge, ipcRenderer } from "electron";
import type { ClezarBridge, EstadoAtualizacao, EstadoSessao, EventoDeWhatsapp } from "@comum/tipos";

// Um ouvinte só no IPC: o processo principal abre a conexão com a API enquanto houver alguém ouvindo, e fecha quando o último sai.
const ouvintesDeWhatsapp = new Set<(evento: EventoDeWhatsapp) => void>();
const aoChegarEventoDeWhatsapp = (_evento: unknown, evento: EventoDeWhatsapp) => {
  for (const ouvinte of ouvintesDeWhatsapp) ouvinte(evento);
};

const bridge: ClezarBridge = {
  app: {
    versao: () => ipcRenderer.invoke("app:versao"),
  },
  janela: {
    tema: (tema) => ipcRenderer.invoke("janela:tema", tema),
  },
  servidor: {
    disponivel: () => ipcRenderer.invoke("servidor:disponivel"),
    versao: () => ipcRenderer.invoke("servidor:versao"),
    baixarNovaVersao: () => ipcRenderer.invoke("servidor:baixar"),
  },
  sessao: {
    estado: () => ipcRenderer.invoke("sessao:estado"),
    login: (login, senha) => ipcRenderer.invoke("sessao:login", login, senha),
    selecionarEmpresa: (id) => ipcRenderer.invoke("sessao:selecionar-empresa", id),
    trocarSenha: (atual, nova) => ipcRenderer.invoke("sessao:trocar-senha", atual, nova),
    sair: () => ipcRenderer.invoke("sessao:sair"),
    recarregar: () => ipcRenderer.invoke("sessao:recarregar"),
    aoMudar: (ouvinte) => {
      const tratador = (_evento: unknown, estado: EstadoSessao) => ouvinte(estado);
      ipcRenderer.on("sessao:mudou", tratador);
      return () => ipcRenderer.removeListener("sessao:mudou", tratador);
    },
  },
  api: {
    requisitar: (req) => ipcRenderer.invoke("api:requisitar", req),
  },
  impressao: {
    salvarPdf: (nome) => ipcRenderer.invoke("impressao:salvar-pdf", nome),
    imprimir: () => ipcRenderer.invoke("impressao:imprimir"),
  },
  endereco: {
    consultarCep: (cep) => ipcRenderer.invoke("endereco:cep", cep),
    localizar: (endereco) => ipcRenderer.invoke("endereco:localizar", endereco),
    cidades: (uf) => ipcRenderer.invoke("endereco:cidades", uf),
  },
  whatsapp: {
    aoReceberEvento: (ouvinte) => {
      if (ouvintesDeWhatsapp.size === 0) {
        ipcRenderer.on("whatsapp:evento", aoChegarEventoDeWhatsapp);
        void ipcRenderer.invoke("whatsapp:ouvir");
      }
      ouvintesDeWhatsapp.add(ouvinte);
      return () => {
        if (!ouvintesDeWhatsapp.delete(ouvinte) || ouvintesDeWhatsapp.size > 0) return;
        ipcRenderer.removeListener("whatsapp:evento", aoChegarEventoDeWhatsapp);
        void ipcRenderer.invoke("whatsapp:parar");
      };
    },
  },
  atualizacao: {
    estado: () => ipcRenderer.invoke("atualizacao:estado"),
    instalar: () => ipcRenderer.invoke("atualizacao:instalar"),
    verificar: () => ipcRenderer.invoke("atualizacao:verificar"),
    aoMudar: (ouvinte) => {
      const tratador = (_evento: unknown, estado: EstadoAtualizacao) => ouvinte(estado);
      ipcRenderer.on("atualizacao:mudou", tratador);
      return () => ipcRenderer.removeListener("atualizacao:mudou", tratador);
    },
  },
};

contextBridge.exposeInMainWorld("clezar", bridge);
