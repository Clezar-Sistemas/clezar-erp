#!/usr/bin/env node
// Deixa o ambiente de desenvolvimento pronto para simular: duas empresas, usuários já com senha definitiva
// e clientes de exemplo. Pode rodar de novo: só cria o que ainda não existe. A API precisa estar no ar
// (scripts/dev/api.sh). Só para desenvolvimento local; as senhas abaixo são de teste.
const BASE = process.env.DEV_API ?? "http://localhost:8080";
const ADMIN = { login: "admin", inicial: "Dev-Senha-1234", final: "Dev-Root-5678" };
const SENHA_USUARIO = "Dev-Senha-5678";
const TEMPORARIA = "Temp-Dev-9012-x";

async function req(metodo, caminho, corpo, token) {
  const r = await fetch(BASE + caminho, {
    method: metodo,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });
  const texto = await r.text();
  const dados = texto ? JSON.parse(texto) : null;
  if (!r.ok) throw Object.assign(new Error(`${metodo} ${caminho} → ${r.status} ${texto.slice(0, 200)}`), { status: r.status });
  return dados;
}

async function entrar(login, senha) {
  return req("POST", "/api/auth/login", { login, senha });
}

/** Entra com a senha definitiva; se ainda for a temporária, troca e devolve a sessão nova. */
async function sessaoDefinitiva(login, definitiva, temporaria) {
  try {
    return await entrar(login, definitiva);
  } catch (e) {
    if (e.status !== 401) throw e;
  }
  const temp = await entrar(login, temporaria);
  return req("POST", "/api/auth/trocar-senha", { senhaAtual: temporaria, novaSenha: definitiva }, temp.accessToken);
}

try {
  await fetch(`${BASE}/health/ready`).then((r) => { if (!r.ok) throw new Error(String(r.status)); });
} catch {
  console.error(`A API não respondeu em ${BASE}. Rode scripts/dev/api.sh em outro terminal e tente de novo.`);
  process.exit(1);
}

const admin = await sessaoDefinitiva(ADMIN.login, ADMIN.final, ADMIN.inicial);
const tokenAdmin = admin.accessToken;

// Empresas
const empresas = {};
for (const nome of ["Empresa Dev A", "Empresa Dev B"]) {
  const achadas = await req("GET", `/api/admin/empresas?filtro=${encodeURIComponent(`nome:${nome}`)}&tamanho=100`, undefined, tokenAdmin);
  empresas[nome] = achadas.itens.find((e) => e.nome === nome) ?? (await req("POST", "/api/admin/empresas", { nome }, tokenAdmin));
}
const [a, b] = [empresas["Empresa Dev A"].id, empresas["Empresa Dev B"].id];

// Usuários (o administrador também entra nas duas empresas, para poder usar o app)
async function garantirUsuario(login, nome, empresaIds) {
  const achados = await req("GET", `/api/admin/usuarios?filtro=${encodeURIComponent(`login:${login}`)}&tamanho=100`, undefined, tokenAdmin);
  const existente = achados.itens.find((u) => u.login === login);
  if (!existente) {
    await req("POST", "/api/admin/usuarios", { nome, login, senhaTemporaria: TEMPORARIA, empresaIds }, tokenAdmin);
    await sessaoDefinitiva(login, SENHA_USUARIO, TEMPORARIA);
  } else {
    await req("PUT", `/api/admin/usuarios/${existente.id}`, { nome: existente.nome, ativo: true, empresaIds }, tokenAdmin);
  }
}
await garantirUsuario(ADMIN.login, "Administrador (dev)", [a, b]);
await garantirUsuario("ana.dev", "Ana (dev)", [a, b]);
await garantirUsuario("bia.dev", "Bia (dev)", [b]);

// Clientes de exemplo na Empresa Dev A, criados como a Ana
function cpf(semente) {
  const dv = (base) => {
    const soma = [...base].reduce((s, d, i) => s + Number(d) * (base.length + 1 - i), 0);
    const resto = (soma * 10) % 11;
    return String(resto === 10 ? 0 : resto);
  };
  let base = String(100000000 + ((semente * 7919) % 899999999)).slice(0, 9);
  base += dv(base);
  return base + dv(base);
}
const ana = await sessaoDefinitiva("ana.dev", SENHA_USUARIO, TEMPORARIA);
const naEmpresaA = await req("POST", "/api/auth/empresa", { empresaId: a }, ana.accessToken);
const total = (await req("GET", "/api/clientes?tamanho=1", undefined, naEmpresaA.accessToken)).total;
if (Number(total) < 25) {
  const nomes = ["Ana", "Beatriz", "Carla", "Daniela", "Eduarda", "Fernanda", "Gabriela", "Helena", "Isabela", "Joana"];
  const sobrenomes = ["Silva", "Souza", "Oliveira", "Santos", "Lima", "Pereira", "Costa", "Ribeiro", "Almeida", "Nunes"];
  const cidades = [["Curitiba", "PR"], ["Londrina", "PR"], ["Maringá", "PR"], ["Joinville", "SC"], ["Florianópolis", "SC"]];
  for (let i = 0; i < 25; i++) {
    const [cidade, uf] = cidades[i % cidades.length];
    const revendedora = i % 5 === 0;
    await req("POST", "/api/clientes", {
      nome: `${nomes[i % nomes.length]} ${sobrenomes[(i * 3) % sobrenomes.length]}`,
      tipoDePreco: revendedora ? "Atacado" : "Varejo",
      ehRevendedora: revendedora,
      documento: i % 3 === 0 ? null : cpf(i + 1),
      telefone: `4199${String(1000000 + i * 4321).slice(0, 7)}`,
      email: null, cep: null, logradouro: null, numero: null, complemento: null, bairro: null,
      cidade, uf, observacao: null, versao: null,
    }, naEmpresaA.accessToken).catch((e) => { if (e.status !== 409) throw e; });
  }
}

console.log(`
Ambiente de desenvolvimento pronto (${BASE}).

  Servidor no app:  ${BASE}

  Usuário      Senha            Empresas
  ana.dev      ${SENHA_USUARIO}   Empresa Dev A e Empresa Dev B
  bia.dev      ${SENHA_USUARIO}   Empresa Dev B
  admin        ${ADMIN.final}   as duas (administrador global: acessa /api/admin)

A Empresa Dev A tem 25 clientes de exemplo (5 revendedoras). A Empresa Dev B começa vazia,
útil para conferir o isolamento entre empresas.
`);
