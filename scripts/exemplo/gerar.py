#!/usr/bin/env python3
"""Monta os dados de exemplo usando a PRÓPRIA API (como um usuário faria), para que tudo respeite as regras de negócio: estoque,
títulos financeiros, numeração, comissão... Quem chama é scripts/gerar-exemplo.sh, que sobe a API num banco vazio e depois exporta o
banco para infra/db/exemplo.sql. Sempre os mesmos dados (semente fixa); só as datas andam com o dia em que se gera.

Uso: gerar.py http://localhost:5199
"""
import json
import random
import sys
import urllib.error
import urllib.request
from datetime import date, timedelta

BASE = sys.argv[1].rstrip("/")
SENHA = "demo1234"  # a de todos os usuários de exemplo (o admin inicial entra com a do Bootstrap e a troca por esta)
SENHA_INICIAL = "inicial-12345"
rnd = random.Random(2026)
HOJE = date.today()
falhas: list[str] = []


class Falha(Exception):
    pass


def chamar(metodo, caminho, corpo=None, token=None):
    dados = None if corpo is None else json.dumps(corpo).encode()
    req = urllib.request.Request(BASE + caminho, data=dados, method=metodo)
    req.add_header("Content-Type", "application/json")
    if token:
        req.add_header("Authorization", f"Bearer {token}")
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            texto = r.read().decode()
            return json.loads(texto) if texto else None
    except urllib.error.HTTPError as e:
        raise Falha(f"{metodo} {caminho} -> {e.code}: {e.read().decode()[:700]}") from None


def tentar(descricao, funcao, *a, **k):
    """Roda e segue em frente se falhar (anota para o relatório final)."""
    try:
        return funcao(*a, **k)
    except Falha as e:
        falhas.append(f"{descricao}: {e}")
        return None


class Sessao:
    def __init__(self, login, senha):
        # Na primeira vez a senha ainda é a temporária (e o sistema obriga a trocar); depois já é a definitiva.
        try:
            s = chamar("POST", "/api/auth/login", {"login": login, "senha": senha})
        except Falha:
            s = chamar("POST", "/api/auth/login", {"login": login, "senha": SENHA})
        if s["deveTrocarSenha"]:
            s = chamar("POST", "/api/auth/trocar-senha", {"senhaAtual": senha, "novaSenha": SENHA}, s["accessToken"])
        self.s = s

    @property
    def token(self):
        return self.s["accessToken"]

    def escolher(self, empresa_id):
        if self.s.get("empresaAtivaId") != empresa_id:
            self.s = chamar("POST", "/api/auth/empresa", {"empresaId": empresa_id}, self.token)
        return self

    def __call__(self, metodo, caminho, corpo=None):
        return chamar(metodo, caminho, corpo, self.token)

    def listar(self, caminho, **q):
        """Todas as páginas (o servidor limita a 100 por página)."""
        todos, pagina = [], 1
        while True:
            qs = "&".join(f"{k}={v}" for k, v in {"tamanho": 100, "pagina": pagina, **q}.items())
            r = self("GET", f"{caminho}?{qs}")
            if not (isinstance(r, dict) and "itens" in r):
                return r
            todos += r["itens"]
            if len(todos) >= int(r["total"]) or not r["itens"]:
                return todos
            pagina += 1


# ---------- geradores de dados brasileiros ----------
FEM = ["Ana", "Beatriz", "Camila", "Daniela", "Eduarda", "Fernanda", "Gabriela", "Helena", "Isabela", "Juliana", "Larissa", "Mariana", "Natália", "Patrícia", "Renata", "Sabrina", "Tatiane", "Vanessa", "Aline", "Bruna", "Carolina", "Débora", "Elaine", "Flávia", "Giovana", "Heloísa", "Ingrid", "Jéssica", "Karina", "Letícia"]
MASC = ["Bruno", "Carlos", "Diego", "Eduardo", "Felipe", "Gustavo", "Henrique", "Igor", "João", "Lucas", "Marcos", "Nicolas", "Otávio", "Paulo", "Rafael", "Samuel", "Thiago", "Vinícius", "André", "Caio"]
SOBRE = ["Silva", "Souza", "Oliveira", "Santos", "Pereira", "Lima", "Ferreira", "Costa", "Rodrigues", "Almeida", "Nascimento", "Carvalho", "Araújo", "Ribeiro", "Martins", "Barbosa", "Gomes", "Cardoso", "Mendes", "Rocha", "Dias", "Teixeira", "Moreira", "Nunes", "Prado"]
CIDADES = [
    ("São Paulo", "SP", "01310100", "Bela Vista", "Avenida Paulista", -23.5614, -46.6559),
    ("Campinas", "SP", "13015904", "Centro", "Rua Barão de Jaguara", -22.9056, -47.0608),
    ("Belo Horizonte", "MG", "30130010", "Centro", "Avenida Afonso Pena", -19.9167, -43.9345),
    ("Curitiba", "PR", "80010000", "Centro", "Rua XV de Novembro", -25.4284, -49.2733),
    ("Rio de Janeiro", "RJ", "20040020", "Centro", "Avenida Rio Branco", -22.9068, -43.1729),
    ("Salvador", "BA", "40020000", "Comércio", "Avenida da França", -12.9714, -38.5014),
    ("Porto Alegre", "RS", "90010000", "Centro Histórico", "Rua dos Andradas", -30.0346, -51.2177),
    ("Goiânia", "GO", "74003010", "Setor Central", "Avenida Goiás", -16.6869, -49.2648),
    ("Fortaleza", "CE", "60025000", "Centro", "Rua Major Facundo", -3.7319, -38.5267),
    ("Londrina", "PR", "86010000", "Centro", "Avenida Paraná", -23.3045, -51.1696),
]


def dv_cpf(nove):
    def d(base, pesos):
        r = sum(int(x) * p for x, p in zip(base, pesos)) % 11
        return "0" if r < 2 else str(11 - r)
    d1 = d(nove, range(10, 1, -1))
    d2 = d(nove + d1, range(11, 1, -1))
    return nove + d1 + d2


def cpf():
    while True:
        n = "".join(str(rnd.randint(0, 9)) for _ in range(9))
        if len(set(n)) > 1:
            return dv_cpf(n)


def cnpj():
    base = "".join(str(rnd.randint(0, 9)) for _ in range(8)) + "0001"

    def d(b, pesos):
        r = sum(int(x) * p for x, p in zip(b, pesos)) % 11
        return "0" if r < 2 else str(11 - r)
    d1 = d(base, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2])
    d2 = d(base + d1, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2])
    return base + d1 + d2


def pessoa(nome, doc, extra=None):
    c = rnd.choice(CIDADES)
    ddd = rnd.choice(["11", "19", "31", "41", "21", "71", "51", "62", "85", "43"])
    login = nome.lower().replace(" ", ".").replace("á", "a").replace("ã", "a").replace("é", "e").replace("í", "i").replace("ó", "o").replace("ú", "u").replace("ç", "c").replace("â", "a").replace("ê", "e")
    corpo = {
        "nome": nome, "documento": doc, "telefone": f"{ddd}9{rnd.randint(10000000, 99999999)}", "email": f"{login}@exemplo.com.br",
        "cep": c[2], "logradouro": c[4], "numero": str(rnd.randint(1, 1999)), "complemento": rnd.choice([None, None, "Sala 2", "Apto 31", "Fundos"]),
        "bairro": c[3], "cidade": c[0], "uf": c[1], "latitude": round(c[5] + rnd.uniform(-0.01, 0.01), 6), "longitude": round(c[6] + rnd.uniform(-0.01, 0.01), 6),
        "observacao": rnd.choice([None, None, None, "Prefere contato por WhatsApp", "Paga sempre em dia", "Retira na loja"]), "versao": None,
    }
    corpo.update(extra or {})
    return corpo


def nome_pessoa(i):
    primeiro = FEM[i % len(FEM)] if i % 4 else MASC[i % len(MASC)]
    return f"{primeiro} {SOBRE[(i * 7) % len(SOBRE)]} {SOBRE[(i * 3 + 5) % len(SOBRE)]}"


def dia(dias_atras):
    return (HOJE - timedelta(days=dias_atras)).isoformat()


def dia_a_frente(dias):
    return (HOJE + timedelta(days=dias)).isoformat()


def dinheiro(v):
    return round(float(v), 2)


# ---------- o que cada empresa tem ----------
EMPRESAS = [
    {"nome": "Sono Leve Pijamas", "cor": "#6b4eff", "whatsapp": "11987654321", "instagram": "sonoleve.pijamas", "endereco": "Rua das Flores, 120 - Bom Retiro, São Paulo/SP",
     "escala": 1.0, "marcas": ["Sono Leve", "Sono Leve Kids", "Noite Doce", "Lua Cheia"]},
    {"nome": "Lua Nova Confecções", "cor": "#e0558a", "whatsapp": "19991234567", "instagram": "luanova.confeccoes", "endereco": "Avenida Brasil, 800 - Centro, Campinas/SP",
     "escala": 0.6, "marcas": ["Lua Nova", "Estrela Guia", "Cantinho do Sono"]},
    {"nome": "Aconchego Baby", "cor": "#2fa08a", "whatsapp": "31988887777", "instagram": "aconchego.baby", "endereco": "Rua Bahia, 450 - Savassi, Belo Horizonte/MG",
     "escala": 0.35, "marcas": ["Aconchego", "Soneca"]},
    {"nome": "Noite Estrelada Moda Íntima", "cor": "#d98a1f", "whatsapp": "41999990000", "instagram": "noiteestrelada.moda", "endereco": "Rua Augusta, 77 - Centro, Curitiba/PR",
     "escala": 0.25, "marcas": ["Noite Estrelada"]},
]

USUARIOS = [
    ("Usuário 1", "usuario1", [0, 1]),
    ("Usuário 2", "usuario2", [0]),
    ("Usuário 3", "usuario3", [0, 2]),
    ("Usuário 4", "usuario4", [1]),
    ("Usuário 5", "usuario5", [2]),
    ("Usuário 6", "usuario6", [3]),
    ("Usuário 7", "usuario7", [0, 1, 2, 3]),
]

MODELOS = ["Pijama longo", "Pijama curto", "Pijama americano", "Camisola", "Short-doll", "Pijama de moletom", "Robe", "Macacão"]
ESTAMPAS = ["listrado", "xadrez", "floral", "poá", "liso", "estrelas", "ursinhos", "frutas", "gatinhos", "nuvens", "folhagem", "coração"]
TECIDOS = ["100% algodão", "Algodão com elastano", "Malha de viscose", "Moletom flanelado", "Soft", "Malha fria"]


def montar_empresa(adm, idx, cfg, empresa_id, login):
    """Usa a sessão de um usuário da empresa para criar o que a empresa teria em operação."""
    s = Sessao(login, SENHA_INICIAL).escolher(empresa_id)
    esc = cfg["escala"]
    n = lambda base: max(2, round(base * esc))  # noqa: E731
    print(f"  - {cfg['nome']} (escala {esc})")

    # --- financeiro básico ---
    bancos = s.listar("/api/financeiro/bancos", busca="")
    banco = bancos[0]["id"] if bancos else None
    caixa = s("POST", "/api/financeiro/contas-bancarias", {"nome": "Caixa da loja", "tipo": "Caixa", "bancoId": None, "agencia": None, "numero": None, "saldoInicial": 500, "versao": None})
    conta = s("POST", "/api/financeiro/contas-bancarias", {"nome": "Conta principal", "tipo": "ContaCorrente", "bancoId": banco, "agencia": "0001", "numero": "12345-6", "saldoInicial": 8000, "versao": None})
    s("POST", "/api/financeiro/meios-de-pagamento/comuns")
    operadora = s("POST", "/api/financeiro/operadoras", {"nome": "Cielo", "versao": None})
    # Cada meio precisa dizer em que conta o dinheiro cai (caixa para dinheiro, a conta principal para o resto) e, no cartão, as taxas.
    for resumo in s.listar("/api/financeiro/meios-de-pagamento"):
        m = s("GET", f"/api/financeiro/meios-de-pagamento/{resumo['id']}")
        cartao = m["tipo"] in ("CartaoDeCredito", "CartaoDeDebito")
        taxas = []
        if m["tipo"] == "CartaoDeDebito":
            taxas = [{"bandeira": "Qualquer", "parcelas": 1, "taxaPercentual": 1.6}]
        elif m["tipo"] == "CartaoDeCredito":
            taxas = [{"bandeira": "Qualquer", "parcelas": p, "taxaPercentual": round(2.9 + 0.7 * (p - 1), 2)} for p in (1, 2, 3, 4, 5, 6)]
        s("PUT", f"/api/financeiro/meios-de-pagamento/{m['id']}", {
            "nome": m["nome"], "tipo": m["tipo"], "aceitaParcelas": m["aceitaParcelas"], "quemPagaATaxa": m["quemPagaATaxa"], "aguardaConciliacao": m["aguardaConciliacao"],
            "contaBancariaId": (caixa if m["tipo"] == "Dinheiro" else conta)["id"], "prazoEmDiasUteis": 1 if m["tipo"] == "CartaoDeDebito" else (30 if m["tipo"] == "CartaoDeCredito" else 0),
            "modo": m["modo"], "operadoraId": operadora["id"] if cartao else None, "taxas": taxas, "versao": m["versao"]})
    meios = {m["nome"]: m for m in s.listar("/api/financeiro/meios-de-pagamento")}
    print("    meios:", ", ".join(f"{k}({v['tipo']})" for k, v in meios.items()))
    for nome_c in ["À vista", "30 dias", "2x (30/60)", "3x (30/60/90)"]:
        parcelas = {"À vista": 1, "30 dias": 1, "2x (30/60)": 2, "3x (30/60/90)": 3}[nome_c]
        s("POST", "/api/compras/condicoes-de-pagamento", {"nome": nome_c, "numeroDeParcelas": parcelas, "primeiroVencimentoEmDias": 0 if nome_c == "À vista" else 30, "intervaloEmDias": 30, "versao": None})
    condicoes = {c["nome"]: c["id"] for c in s.listar("/api/compras/condicoes-de-pagamento")}
    cat_fin = {c["nome"]: c["id"] for c in s.listar("/api/financeiro/categorias-financeiras")}
    for nome_c, nat in [("Venda de pijamas", "Receita"), ("Outras receitas", "Receita"), ("Tecidos e aviamentos", "Despesa"), ("Aluguel", "Despesa"),
                        ("Energia e água", "Despesa"), ("Salários", "Despesa"), ("Marketing", "Despesa"), ("Fretes", "Despesa"), ("Costura terceirizada", "Despesa")]:
        if nome_c not in cat_fin:
            cat_fin[nome_c] = s("POST", "/api/financeiro/categorias-financeiras", {"nome": nome_c, "natureza": nat, "parentId": None, "versao": None})["id"]
    s("PUT", "/api/vendas/configuracao", {"permitirVendaSemEstoque": idx == 3, "avisarVendaSemEstoque": True, "destacarTamanhosSemEstoque": True, "diasDeAlertaDeEncomenda": 3,
                                          "mensagemDeEncomendaParcial": None, "mensagemDeEncomendaConcluida": None, "identificacaoNoAviso": "Referencia"})
    return s, {"caixa": caixa, "conta": conta, "meios": meios, "condicoes": condicoes, "cat_fin": cat_fin, "operadora": operadora}, n


def popular(s, idx, cfg, base, n):
    meios, conta, caixa, cat_fin, condicoes = base["meios"], base["conta"], base["caixa"], base["cat_fin"], base["condicoes"]

    # --- cadastros de produto ---
    marcas = [s("POST", "/api/estoque/marcas", {"nome": m, "versao": None})["id"] for m in cfg["marcas"]]
    colecoes = [s("POST", "/api/estoque/colecoes", {"nome": c, "versao": None})["id"] for c in ["Verão", "Inverno", "Outono/Primavera", "Dia das Mães", "Natal"][: max(2, n(5))]]
    comps = [s("POST", "/api/estoque/composicoes", {"nome": c, "versao": None})["id"] for c in TECIDOS[: max(2, n(6))]]
    arvore = {}
    for nome, pai in [("Feminino", None), ("Masculino", None), ("Infantil", None), ("Bebê", None), ("Adulto longo", "Feminino"), ("Adulto curto", "Feminino"), ("Camisolas", "Feminino"),
                      ("Pijama masculino", "Masculino"), ("Menina", "Infantil"), ("Menino", "Infantil")]:
        if idx >= 2 and nome in ("Menina", "Menino", "Masculino", "Pijama masculino"):
            continue
        arvore[nome] = s("POST", "/api/estoque/categorias", {"nome": nome, "parentId": arvore.get(pai) if pai else None, "versao": None})["id"]
    categorias = list(arvore.values())
    adulto = s("POST", "/api/estoque/grades", {"nome": "Adulto", "tamanhos": [{"id": None, "nome": x} for x in ["P", "M", "G", "GG"]], "versao": None})
    infantil = s("POST", "/api/estoque/grades", {"nome": "Infantil", "tamanhos": [{"id": None, "nome": x} for x in ["2", "4", "6", "8", "10", "12"]], "versao": None})
    grades = [adulto, infantil]
    selos = [s("POST", "/api/estoque/selos", {"nome": x, "versao": None})["id"] for x in ["Novidade", "Promoção", "100% algodão", "Brilha no escuro", "Edição limitada"]]

    # --- pessoas ---
    clientes = [s("POST", "/api/vendas/clientes", pessoa(nome_pessoa(i + idx * 31), cpf() if i % 9 else None))["id"] for i in range(n(60))]
    revendedores = [s("POST", "/api/fichas/revendedores", pessoa(nome_pessoa(i + 100 + idx * 17), cpf(), {"comissaoPadrao": rnd.choice([15, 20, 25, 30])}))["id"] for i in range(n(12))]
    fornecedores = [s("POST", "/api/compras/fornecedores", pessoa(nome, cnpj()))["id"] for nome in ["Malharia Fio Fino", "Tecidos Boa Vista", "Aviamentos Central", "Embalagens Pack", "Etiquetas & Cia", "Facção Costura Certa", "Estamparia Cores", "Transportes Rápido"][: max(2, n(8))]]

    # --- produtos (com estoque inicial, fotos entram depois pelo shell) ---
    produtos = []
    for i in range(n(40)):
        grade = grades[0] if i % 3 else grades[1]
        tamanhos = [t["nome"] for t in grade["tamanhos"]]
        varejo = rnd.randint(59, 219) + 0.90
        corpo = {
            "referencia": f"R{1001 + i}", "nome": f"{MODELOS[i % len(MODELOS)]} {ESTAMPAS[(i * 5) % len(ESTAMPAS)]}", "marcaId": marcas[i % len(marcas)],
            "categoriaId": rnd.choice(categorias) if i % 5 else None, "colecaoId": colecoes[i % len(colecoes)] if i % 3 != 2 else None, "composicaoId": comps[i % len(comps)] if i % 6 != 5 else None,
            "fechado": i % 3 == 0, "gradeId": grade["id"], "precoVarejo": varejo, "precoAtacado": round(varejo * 0.7, 2), "custo": None if i % 7 == 0 else round(varejo * 0.4, 2),
            "estoqueInicial": [{"tamanho": t, "quantidade": max(0, rnd.randint(-6, 30))} for t in tamanhos], "versao": None,
            "seloIds": rnd.sample(selos, rnd.choice([0, 0, 1, 1, 2])),
        }
        corpo["estoqueInicial"] = [e for e in corpo["estoqueInicial"] if e["quantidade"] > 0]
        p = s("POST", "/api/estoque/produtos", corpo)
        produtos.append(p)
    skus = [(p, k) for p in produtos for k in s("GET", f"/api/estoque/produtos/{p['id']}")["skus"]]
    print(f"    {len(clientes)} clientes, {len(revendedores)} revendedores, {len(fornecedores)} fornecedores, {len(produtos)} produtos, {len(skus)} SKUs")

    def com_estoque(minimo=1):
        atuais = []
        for p in produtos:
            d = s("GET", f"/api/estoque/produtos/{p['id']}")
            atuais += [(d, k) for k in d["skus"] if k["saldo"] >= minimo]
        return atuais

    # --- estoque: entradas e saídas avulsas, e um inventário ---
    for p in produtos[: n(12)]:
        d = s("GET", f"/api/estoque/produtos/{p['id']}")
        tentar("entrada", s, "POST", "/api/estoque/movimentacoes", {"produtoId": p["id"], "tipo": "Entrada", "observacao": "Reposição de estoque", "itens": [{"skuId": k["id"], "quantidade": rnd.randint(3, 12)} for k in d["skus"][:3]]})
    for p in produtos[n(12): n(12) + n(5)]:
        d = s("GET", f"/api/estoque/produtos/{p['id']}")
        com = [k for k in d["skus"] if k["saldo"] > 2]
        if com:
            tentar("saída", s, "POST", "/api/estoque/movimentacoes", {"produtoId": p["id"], "tipo": "Saida", "observacao": "Peça com defeito de costura", "itens": [{"skuId": com[0]["id"], "quantidade": 1}]})
    d = s("GET", f"/api/estoque/produtos/{produtos[0]['id']}")
    tentar("inventário", s, "POST", "/api/estoque/inventario", {"observacao": "Contagem do mostruário", "itens": [{"skuId": k["id"], "contado": max(0, k["saldo"] - rnd.choice([0, 0, 1])), "saldoVisto": k["saldo"]} for k in d["skus"]]})

    # --- compras de matéria-prima (algumas pagas na hora) ---
    insumos = [("Malha de algodão penteado", "kg", 38.5), ("Elástico 30mm", "m", 1.9), ("Botões 15mm", "un", 0.35), ("Etiqueta bordada", "un", 0.8), ("Linha 120", "cone", 7.2), ("Renda guipir", "m", 6.4), ("Embalagem plástica", "un", 0.6)]
    compras = []
    for i in range(n(14)):
        itens = [{"descricao": d, "unidade": u, "quantidade": rnd.randint(5, 120), "valorUnitario": v} for d, u, v in rnd.sample(insumos, rnd.randint(1, 4))]
        pagar_agora = {"contaBancariaId": conta["id"], "meioDePagamentoId": meios.get("PIX", {}).get("id")} if i % 3 == 0 else None
        c = tentar("compra", s, "POST", "/api/compras", {
            "fornecedorId": fornecedores[i % len(fornecedores)], "data": dia(rnd.randint(3, 80)), "documentoDoFornecedor": f"NF {rnd.randint(1000, 9999)}" if i % 2 else None,
            "itens": itens, "desconto": rnd.choice([0, 0, 15]), "frete": rnd.choice([0, 0, 35, 60]), "condicaoDePagamentoId": condicoes["À vista" if pagar_agora else rnd.choice(["30 dias", "2x (30/60)", "3x (30/60/90)"])],
            "categoriaFinanceiraId": cat_fin["Tecidos e aviamentos"], "observacao": None, "pagarAgora": pagar_agora})
        if c:
            compras.append((c, pagar_agora))
    a_prazo = [c for c, paga in compras if not paga]
    if a_prazo:
        tentar("cancelar compra", s, "POST", f"/api/compras/{a_prazo[-1]['id']}/cancelar", {"motivo": "Pedido duplicado"})

    # --- vendas ---
    dinheiro_m, pix, debito, credito = (meios.get(k) for k in ("Dinheiro", "PIX", "Cartão de débito", "Cartão de crédito"))
    print("    vendas...")
    vendas = []
    for i in range(n(80)):
        disponiveis = com_estoque() if i % 10 == 0 else disponiveis  # reconsulta de tempos em tempos (o estoque muda a cada venda)
        escolhidos = rnd.sample(disponiveis, min(len(disponiveis), rnd.randint(1, 3)))
        atacado = rnd.random() < 0.2
        itens, total = [], 0.0
        for d, k in escolhidos:
            q = min(k["saldo"], rnd.randint(1, 3))
            preco = d["precoAtacado"] if atacado else d["precoVarejo"]
            desc = rnd.choice([0, 0, 0, 5])
            itens.append({"skuId": k["id"], "quantidade": q, "precoUnitario": None, "desconto": desc})
            total += q * preco - desc
        desconto = rnd.choice([0, 0, 0, 10])
        total = round(total - desconto, 2)
        forma = rnd.choice(["pix", "dinheiro", "debito", "credito", "credito3", "misto"])
        if forma == "pix" and pix:
            pags = [{"meioDePagamentoId": pix["id"], "valor": total, "parcelas": 1, "bandeira": None, "primeiroVencimento": None}]
        elif forma == "debito" and debito:
            pags = [{"meioDePagamentoId": debito["id"], "valor": total, "parcelas": 1, "bandeira": "Visa", "primeiroVencimento": None}]
        elif forma in ("credito", "credito3") and credito:
            pags = [{"meioDePagamentoId": credito["id"], "valor": total, "parcelas": 1 if forma == "credito" else 3, "bandeira": rnd.choice(["Visa", "Mastercard", "Elo"]), "primeiroVencimento": None}]
        elif forma == "misto" and pix and dinheiro_m:
            metade = round(total / 2, 2)
            pags = [{"meioDePagamentoId": dinheiro_m["id"], "valor": metade, "parcelas": 1, "bandeira": None, "primeiroVencimento": None}, {"meioDePagamentoId": pix["id"], "valor": round(total - metade, 2), "parcelas": 1, "bandeira": None, "primeiroVencimento": None}]
        else:
            pags = [{"meioDePagamentoId": (dinheiro_m or pix)["id"], "valor": total, "parcelas": 1, "bandeira": None, "primeiroVencimento": None}]
        # Parte de quem paga em dinheiro entrega uma nota maior e leva troco.
        if forma == "dinheiro" and dinheiro_m and i % 2 == 0 and total % 50:
            pags[0]["troco"] = round(50 - total % 50, 2)
        v = tentar("venda", s, "POST", "/api/vendas", {
            "clienteId": rnd.choice(clientes) if i % 4 else None, "data": dia(rnd.randint(0, 75)), "origem": rnd.choice(["Balcao", "Balcao", "WhatsApp"]), "tipoDePreco": "Atacado" if atacado else "Varejo",
            "itens": itens, "desconto": desconto, "pagamentos": pags, "observacao": rnd.choice([None, None, None, "Presente", "Entrega combinada"])})
        if v:
            vendas.append(v)
        disponiveis = com_estoque() if v and i % 10 == 9 else disponiveis
    print(f"    {len(vendas)} vendas")
    if len(vendas) > 6:
        tentar("cancelar venda", s, "POST", f"/api/vendas/{vendas[3]['id']}/cancelar", {"motivo": "Cliente desistiu"})
        for v in vendas[5:7]:
            det = s("GET", f"/api/vendas/{v['id']}")
            item = det["itens"][0]
            tentar("devolução", s, "POST", f"/api/vendas/{v['id']}/devolucoes", {"data": None, "motivo": "Tamanho não serviu", "itens": [{"itemDeVendaId": item["id"], "quantidade": 1}],
                                                                              "voltarParaEncomenda": False, "troca": [], "pagamentos": [], "contaBancariaId": conta["id"]})

    # --- encomendas ---
    print("    encomendas...")
    encomendas = []
    for i in range(n(10)):
        disponiveis = com_estoque(0)
        escolhidos = rnd.sample(disponiveis, min(len(disponiveis), rnd.randint(1, 3)))
        itens, total = [], 0.0
        for d, k in escolhidos:
            q = rnd.randint(2, 6)
            itens.append({"skuId": k["id"], "quantidade": q, "precoUnitario": None, "doEstoque": False})
            total += q * d["precoVarejo"]
        if itens and i % 3 == 0:
            itens[0]["observacao"] = "Sem bolso e com a barra mais curta"
        # De vez em quando, uma peça que não está no cadastro.
        if i % 4 == 1:
            itens.append({"skuId": None, "quantidade": 1, "precoUnitario": 189.9, "doEstoque": False, "descricao": "Pijama no tecido da cliente", "tamanho": "Sob medida", "observacao": "A cliente traz o tecido"})
            total += 189.9
        sinal = round(total * 0.3, 2)
        e = tentar("encomenda", s, "POST", "/api/encomendas", {
            "clienteId": rnd.choice(clientes), "dataDoPedido": dia(rnd.randint(5, 40)), "previsaoDeEntrega": dia_a_frente(rnd.randint(-5, 25)), "horaDeEntrega": rnd.choice([None, "09:00", "10:30", "14:00", "15:30", "17:00"]), "itens": itens,
            "pagamentos": [{"meioDePagamentoId": pix["id"], "valor": sinal, "parcelas": 1, "bandeira": None, "primeiroVencimento": None}] if pix else [], "vencimentoDoRestante": dia_a_frente(rnd.randint(10, 30)), "observacao": "Estampa personalizada" if i % 3 == 0 else None})
        if e:
            encomendas.append(e)
    for i, e in enumerate(encomendas):
        det = tentar("ler encomenda", s, "GET", f"/api/encomendas/{e['id']}")
        if not det:
            continue
        if i % 3 == 0:
            tentar("iniciar produção", s, "POST", f"/api/encomendas/{e['id']}/iniciar-producao")
        if i % 3 == 1:
            tentar("produção", s, "POST", f"/api/encomendas/{e['id']}/producao", {"itens": [{"itemDeEncomendaId": it["id"], "quantidade": it["solicitada"]} for it in det["itens"]]})
        if i % 5 == 4:
            tentar("cancelar encomenda", s, "POST", f"/api/encomendas/{e['id']}/cancelar", {"motivo": "Cliente mudou de ideia"})

    # --- fichas de revendedor (consignação) ---
    print("    fichas...")
    fichas = []
    for i in range(n(8)):
        disponiveis = com_estoque(3)
        escolhidos = rnd.sample(disponiveis, min(len(disponiveis), rnd.randint(2, 5)))
        f = tentar("ficha", s, "POST", "/api/fichas", {
            "revendedorId": revendedores[i % len(revendedores)], "dataDeEnvio": dia(rnd.randint(10, 60)), "prazoDeAcerto": dia_a_frente(rnd.randint(-10, 20)), "comissaoPercentual": rnd.choice([15, 20, 25]),
            "itens": [{"skuId": k["id"], "quantidade": min(k["saldo"], rnd.randint(2, 5))} for _, k in escolhidos], "observacao": None})
        if f:
            fichas.append(f)
    for i, f in enumerate(fichas):
        if i % 2:
            continue
        det = tentar("ler ficha", s, "GET", f"/api/fichas/{f['id']}")
        if not det:
            continue
        itens = []
        for it in det["itens"]:
            q = it["saldo"]
            vendida = rnd.randint(0, q)
            itens.append({"itemDeFichaId": it["id"], "vendida": vendida, "devolvida": q - vendida})
        tentar("acerto", s, "POST", f"/api/fichas/{f['id']}/acertos", {"data": dia(rnd.randint(0, 8)), "itens": itens, "pagamentos": [], "vencimentoDoRestante": dia_a_frente(15), "novaFicha": None, "observacao": None})

    # --- contas avulsas, baixas, recorrentes e movimentos entre contas ---
    print("    financeiro...")
    receber = []
    for i in range(n(10)):
        r = tentar("conta a receber", s, "POST", "/api/financeiro/contas-a-receber", {
            "clienteId": rnd.choice(clientes), "revendedorId": None, "descricao": rnd.choice(["Venda a prazo", "Entrega de encomenda", "Acerto de ficha", "Venda para evento"]), "valor": dinheiro(rnd.randint(120, 1500)),
            "parcelas": rnd.choice([1, 2, 3]), "emissao": dia(rnd.randint(10, 60)), "primeiroVencimento": dia_a_frente(rnd.randint(-30, 30)), "meioDePagamentoId": None, "bandeira": None,
            "categoriaFinanceiraId": cat_fin["Venda de pijamas"], "observacao": None, "repassarTaxaAoCliente": False})
        if r:
            receber += r if isinstance(r, list) else [r]
    pagar = []
    for i, (desc, cat, valor) in enumerate([("Aluguel da loja", "Aluguel", 2800), ("Conta de energia", "Energia e água", 640), ("Folha de pagamento", "Salários", 7200), ("Campanha no Instagram", "Marketing", 450),
                                             ("Frete de matéria-prima", "Fretes", 310), ("Facção de costura", "Costura terceirizada", 1900), ("Aluguel da loja", "Aluguel", 2800), ("Conta de energia", "Energia e água", 702)]):
        p = tentar("conta a pagar", s, "POST", "/api/financeiro/contas-a-pagar", {
            "fornecedorId": rnd.choice(fornecedores), "descricao": desc, "valor": valor, "parcelas": 3 if cat in ("Fretes", "Marketing") else 1, "emissao": dia(rnd.randint(5, 70)), "primeiroVencimento": dia(rnd.randint(-15, 60)) if i % 2 else dia_a_frente(rnd.randint(1, 25)),
            "condicaoDePagamentoId": None, "categoriaFinanceiraId": cat_fin[cat], "observacao": None})
        if p:
            pagar += p if isinstance(p, list) else [p]
    for caminho, lista in (("contas-a-receber", receber), ("contas-a-pagar", pagar)):
        for i, t in enumerate(lista[::2]):
            valor = t["saldo"]
            if valor:
                meio = dinheiro_m if dinheiro_m and i % 3 == 0 else pix
                baixa = {"data": dia(rnd.randint(0, 20)), "valor": valor, "juros": 0, "multa": 0, "desconto": 0, "taxa": None, "contaBancariaId": conta["id"], "meioDePagamentoId": meio["id"] if meio else None, "observacao": None}
                if caminho == "contas-a-receber" and meio is dinheiro_m and valor % 50:
                    baixa["troco"] = round(50 - valor % 50, 2)
                tentar("baixa", s, "POST", f"/api/{caminho}/{t['id']}/baixas", baixa)
    for nome_r, valor, dv in [("Aluguel da loja", 2800, 5), ("Internet e telefone", 190, 10), ("Contador", 650, 15)]:
        tentar("recorrente", s, "POST", "/api/financeiro/contas-recorrentes", {"nome": nome_r, "valor": valor, "diaDoVencimento": dv, "fornecedorId": rnd.choice(fornecedores), "categoriaFinanceiraId": cat_fin["Aluguel"], "inicio": dia(120), "fim": None, "observacao": None, "versao": None})
    tentar("gerar recorrentes", s, "POST", "/api/financeiro/contas-recorrentes/gerar")
    tentar("transferência", s, "POST", "/api/financeiro/extrato/transferencias", {"contaDeOrigemId": conta["id"], "contaDeDestinoId": caixa["id"], "data": dia(12), "valor": 1000, "observacao": "Troco do caixa"})
    tentar("ajuste", s, "POST", "/api/financeiro/extrato/ajustes", {"contaBancariaId": caixa["id"], "data": dia(6), "valor": -12.5, "motivo": "Diferença de caixa"})


def main():
    adm = Sessao("admin", SENHA_INICIAL)
    print("Empresas e usuários")
    ids = []
    for cfg in EMPRESAS:
        e = adm("POST", "/api/administracao/empresas", {"nome": cfg["nome"], "versao": None, "logoBase64": None, "cor": cfg["cor"], "whatsapp": cfg["whatsapp"], "instagram": cfg["instagram"], "endereco": cfg["endereco"]})
        ids.append(e["id"])
    for nome, login, quais in USUARIOS:
        adm("POST", "/api/administracao/usuarios", {"nome": nome, "login": login, "senhaTemporaria": SENHA_INICIAL, "empresaIds": [ids[i] for i in quais]})

    print("Operação de cada empresa")
    try:
        for idx, cfg in enumerate(EMPRESAS):
            login = next(l for _, l, q in USUARIOS if idx in q)
            s, base, n = montar_empresa(adm, idx, cfg, ids[idx], login)
            popular(s, idx, cfg, base, n)
    finally:
        if falhas:
            print(f"\n{len(falhas)} chamadas falharam (seguiu em frente):")
            import re
            falhas[:] = [re.sub(r',"traceId":"[^"]*"', "", f) for f in falhas]
            vistas = {}
            for f in falhas:
                vistas.setdefault(f.split(" -> ")[0].split(": ")[0] + " | " + f.split(" -> ")[-1][-330:], 0)
                vistas[f.split(" -> ")[0].split(": ")[0] + " | " + f.split(" -> ")[-1][-330:]] += 1
            for k, v in sorted(vistas.items(), key=lambda x: -x[1])[:25]:
                print(f"  {v}x {k}")
    print("Pronto.")


if __name__ == "__main__":
    main()
