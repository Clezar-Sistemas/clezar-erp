using System.Linq.Expressions;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Listagem;

internal static class ConsultaDeTexto
{
    /// <summary>Escapa % _ e \ para que o que o usuário digita seja sempre texto literal, nunca curinga.</summary>
    internal static string EscaparCuringas(string texto) =>
        texto.Replace("\\", "\\\\", StringComparison.Ordinal).Replace("%", "\\%", StringComparison.Ordinal).Replace("_", "\\_", StringComparison.Ordinal);

    /// <summary>campo contém o texto, ignorando maiúsculas e acentos (extensão unaccent do Postgres).</summary>
    internal static Expression<Func<T, bool>> Contem<T>(Expression<Func<T, string?>> campo, string texto)
    {
        var padrao = $"%{EscaparCuringas(texto.Trim())}%";
        var unaccent = typeof(NpgsqlFullTextSearchDbFunctionsExtensions).GetMethod(
            nameof(NpgsqlFullTextSearchDbFunctionsExtensions.Unaccent), [typeof(DbFunctions), typeof(string)])!;
        var ilike = typeof(NpgsqlDbFunctionsExtensions).GetMethod(
            nameof(NpgsqlDbFunctionsExtensions.ILike), [typeof(DbFunctions), typeof(string), typeof(string), typeof(string)])!;

        var funcoes = Expression.Constant(EF.Functions);
        var valorDoCampo = Expression.Call(unaccent, funcoes, Expression.Coalesce(campo.Body, Expression.Constant("")));
        var valorDoPadrao = Expression.Call(unaccent, funcoes, Expression.Constant(padrao));
        var corpo = Expression.Call(ilike, funcoes, valorDoCampo, valorDoPadrao, Expression.Constant("\\"));
        return Expression.Lambda<Func<T, bool>>(corpo, campo.Parameters);
    }
}
