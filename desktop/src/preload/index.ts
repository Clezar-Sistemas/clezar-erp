import { contextBridge, ipcRenderer } from "electron";
import type { ClezarBridge, EstadoAtualizacao, EstadoSessao } from "@comum/tipos";

const bridge: ClezarBridge = {
  versao: process.env["npm_package_version"] ?? "",
  servidor: {
    definir: (url) => ipcRenderer.invoke("servidor:definir", url),
    disponivel: () => ipcRenderer.invoke("servidor:disponivel"),
  },
  sessao: {
    estado: () => ipcRenderer.invoke("sessao:estado"),
    login: (login, senha) => ipcRenderer.invoke("sessao:login", login, senha),
    selecionarEmpresa: (id) => ipcRenderer.invoke("sessao:selecionar-empresa", id),
    trocarSenha: (atual, nova) => ipcRenderer.invoke("sessao:trocar-senha", atual, nova),
    sair: () => ipcRenderer.invoke("sessao:sair"),
    aoMudar: (ouvinte) => {
      const tratador = (_evento: unknown, estado: EstadoSessao) => ouvinte(estado);
      ipcRenderer.on("sessao:mudou", tratador);
      return () => ipcRenderer.removeListener("sessao:mudou", tratador);
    },
  },
  api: {
    requisitar: (req) => ipcRenderer.invoke("api:requisitar", req),
  },
  endereco: {
    consultarCep: (cep) => ipcRenderer.invoke("endereco:cep", cep),
    localizar: (endereco) => ipcRenderer.invoke("endereco:localizar", endereco),
    cidades: (uf) => ipcRenderer.invoke("endereco:cidades", uf),
  },
  whatsapp: {
    enviar: (pedido) => ipcRenderer.invoke("whatsapp:enviar", pedido),
  },
  atualizacao: {
    estado: () => ipcRenderer.invoke("atualizacao:estado"),
    instalar: () => ipcRenderer.invoke("atualizacao:instalar"),
    aoMudar: (ouvinte) => {
      const tratador = (_evento: unknown, estado: EstadoAtualizacao) => ouvinte(estado);
      ipcRenderer.on("atualizacao:mudou", tratador);
      return () => ipcRenderer.removeListener("atualizacao:mudou", tratador);
    },
  },
};

contextBridge.exposeInMainWorld("clezar", bridge);
