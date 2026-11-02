using System.Globalization;

namespace ClezarERP.Api.Infraestrutura.Desenvolvimento;

/// <summary>CPF e CNPJ com dígitos verificadores corretos, para os dados de exemplo passarem na validação.</summary>
public static class DocumentosDeExemplo
{
    /// <summary>CNPJ de matriz (filial 0001) com os dois dígitos verificadores corretos, a partir dos oito primeiros dígitos.</summary>
    public static string CnpjValido(int oito)
    {
        var cnpj = oito.ToString("D8", CultureInfo.InvariantCulture) + "0001";
        cnpj += Digito(cnpj);
        return cnpj + Digito(cnpj);

        static char Digito(string numero)
        {
            // Pesos de 2 a 9 da direita para a esquerda, recomeçando em 2.
            var soma = 0;
            var peso = 2;
            for (var i = numero.Length - 1; i >= 0; i--)
            {
                soma += (numero[i] - '0') * peso;
                peso = peso == 9 ? 2 : peso + 1;
            }

            var resto = soma % 11;
            return (char)('0' + (resto < 2 ? 0 : 11 - resto));
        }
    }

    /// <summary>CPF com os dois dígitos verificadores corretos, a partir dos nove primeiros dígitos.</summary>
    public static string CpfValido(int nove)
    {
        var cpf = nove.ToString(CultureInfo.InvariantCulture);
        cpf += Digito(cpf);
        return cpf + Digito(cpf);

        static char Digito(string numero)
        {
            var soma = 0;
            for (var i = 0; i < numero.Length; i++)
            {
                soma += (numero[i] - '0') * (numero.Length + 1 - i);
            }

            var resto = soma * 10 % 11;
            return (char)('0' + (resto == 10 ? 0 : resto));
        }
    }
}
