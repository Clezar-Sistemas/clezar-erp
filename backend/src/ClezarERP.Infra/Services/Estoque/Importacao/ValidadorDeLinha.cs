using ClezarERP.Application.Estoque.Importacao;
using ClezarERP.Domain.Comum;
using ClezarERP.Domain.Entities.Estoque;

namespace ClezarERP.Infra.Services.Estoque.Importacao;

/// <summary>
/// Uma linha conferida na forma, ainda sem criar nada: os valores pelo nome da propriedade do pedido, os nomes de cadastro por coluna e os
/// itens por tamanho de cada lista.
/// </summary>
internal sealed record LinhaValida(Dictionary<string, object?> Valores, List<(Coluna Coluna, List<string> Nomes)> Cadastros, Dictionary<GrupoPorTamanho, List<Dictionary<string, object?>>> PorTamanho);

/// <summary>Os erros de uma linha, coluna por coluna. Nulo quando há algum.</summary>
internal static class ValidadorDeLinha
{
    public static LinhaValida? Validar(LinhaDeImportacaoDto linha, CatalogoDaImportacao catalogo, bool criarCadastros, HashSet<string> referenciasDaPlanilha, List<ErroDaImportacaoDto> erros)
    {
        var antes = erros.Count;
        void Erro(string coluna, string mensagem, string? sugestao = null) => erros.Add(new ErroDaImportacaoDto(linha.Linha, coluna, mensagem, sugestao));

        var valores = new Dictionary<string, object?>(StringComparer.Ordinal);
        var cadastros = new List<(Coluna, List<string>)>();
        TamanhosDaGrade? grade = null;
        string nomeDaGrade = "";

        foreach (var coluna in ColunasImportaveis.Fixas)
        {
            var texto = ValoresDaPlanilha.Texto(linha, coluna.Nome);
            if (texto.Length == 0 && coluna.Anotacao.Obrigatorio)
            {
                Erro(coluna.Nome, $"Preencha a coluna {coluna.Nome}.");
                continue;
            }

            if (coluna.Anotacao.Cadastro is { } chave)
            {
                var cadastro = catalogo.Cadastros[chave];
                var nomes = ValoresDaPlanilha.Nomes(texto, coluna.Varios);
                foreach (var nome in nomes)
                {
                    Conferir(coluna.Nome, nome, cadastro);
                }

                cadastros.Add((coluna, nomes));
                if (chave == "grade" && cadastro.Achar(texto) is [{ Ativo: true } achada])
                {
                    grade = catalogo.Grades[achada.Id];
                    nomeDaGrade = texto;
                }

                continue;
            }

            if (ValoresDaPlanilha.Converter(coluna.Tipo, texto, out var valor) is { } motivo)
            {
                Erro(coluna.Nome, motivo);
                continue;
            }

            valores[coluna.Propriedade.Name] = valor;
        }

        var referencia = ValoresDaPlanilha.Texto(linha, "referencia");
        if (referencia.Length > 0 && (catalogo.Referencias.Contains(referencia) || !referenciasDaPlanilha.Add(referencia)))
        {
            Erro("referencia", catalogo.Referencias.Contains(referencia) ? $"A referência {referencia} já existe." : $"A referência {referencia} aparece mais de uma vez.");
        }

        var porTamanho = PorTamanho(linha, grade, nomeDaGrade, Erro);

        return erros.Count > antes ? null : new LinhaValida(valores, cadastros, porTamanho);

        void Conferir(string coluna, string nome, CadastroDaImportacao cadastro)
        {
            var fonte = cadastro.Fonte;
            var (artigo, final) = fonte.Feminino ? ("A", "a") : ("O", "o");
            var achados = cadastro.Achar(nome);
            if (achados.Count > 1)
            {
                var saida = fonte.EmArvore ? "escreva o caminho completo (Adulto>Inverno>Curto)" : "use um nome único";
                Erro(coluna, $"Há mais de um cadastro de {fonte.Nome} chamado {nome}: {saida}.");
            }
            else if (achados is [{ Ativo: false }])
            {
                Erro(coluna, $"{artigo} {fonte.Nome} {nome} está desativad{final}.");
            }
            else if (achados.Count == 0 && !(criarCadastros && cadastro.Criavel))
            {
                var porque = cadastro.Criavel ? "." : ": cadastre antes de importar.";
                Erro(coluna, $"{artigo} {fonte.Nome} {nome} não existe{porque}", cadastro.Parecido(nome));
            }
            else if (achados.Count == 0)
            {
                // A importação cria direto pelo service: os limites que o formulário confere valem aqui.
                var partes = cadastro.Partes(nome);
                if (partes.Any(p => p.Length is < 2 or > 100))
                {
                    Erro(coluna, $"{artigo} {fonte.Nome} {nome}: cada nome tem de 2 a 100 caracteres.");
                }
                else if (partes.Length > ArvoreDeCategorias<Categoria>.ProfundidadeMaxima)
                {
                    Erro(coluna, $"{artigo} {fonte.Nome} {nome} passa de {ArvoreDeCategorias<Categoria>.ProfundidadeMaxima} níveis.");
                }
            }
        }
    }

    /// <summary>Um item por tamanho que tenha algum valor preenchido (zero de quantidade não conta).</summary>
    private static Dictionary<GrupoPorTamanho, List<Dictionary<string, object?>>> PorTamanho(LinhaDeImportacaoDto linha, TamanhosDaGrade? grade, string nomeDaGrade, Action<string, string, string?> erro)
    {
        var itens = ColunasImportaveis.Grupos.ToDictionary(g => g, _ => new Dictionary<string, Dictionary<string, object?>>(StringComparer.Ordinal));
        foreach (var cabecalho in linha.Valores?.Keys ?? [])
        {
            if (ColunasImportaveis.DoTamanho(cabecalho) is not var (coluna, tamanho))
            {
                continue;
            }

            var texto = ValoresDaPlanilha.Texto(linha, cabecalho);
            if (texto.Length == 0)
            {
                continue;
            }

            if (ValoresDaPlanilha.Converter(coluna.Tipo, texto, out var valor) is { } motivo)
            {
                erro(cabecalho, motivo, null);
                continue;
            }

            if (valor is 0 || grade is null)
            {
                continue;
            }

            if (!grade.PorCabecalho.TryGetValue(tamanho, out var nomeDoTamanho))
            {
                erro(cabecalho, $"A grade {nomeDaGrade} não tem o tamanho {tamanho.ToUpperInvariant()}.", null);
                continue;
            }

            var doGrupo = itens.Single(i => i.Key.Colunas.Contains(coluna)).Value;
            if (!doGrupo.TryGetValue(nomeDoTamanho, out var item))
            {
                doGrupo[nomeDoTamanho] = item = new Dictionary<string, object?>(StringComparer.Ordinal) { ["Tamanho"] = nomeDoTamanho };
            }

            item[coluna.Propriedade.Name] = valor;
        }

        return itens.ToDictionary(i => i.Key, i => i.Value.Values.ToList());
    }
}
