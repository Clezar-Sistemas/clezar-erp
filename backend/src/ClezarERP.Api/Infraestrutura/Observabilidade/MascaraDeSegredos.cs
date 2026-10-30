using System.Reflection;
using Serilog.Core;
using Serilog.Events;

namespace ClezarERP.Api.Infraestrutura.Observabilidade;

/// <summary>Quando um objeto é registrado com {@Objeto}, troca por *** o valor de propriedades sensíveis.</summary>
public sealed class MascaraDeSegredos : IDestructuringPolicy
{
    private static readonly string[] Sensiveis =
        ["senha", "token", "authorization", "chave", "key", "segredo", "secret", "password", "hash"];

    public bool TryDestructure(object value, ILogEventPropertyValueFactory propertyValueFactory, out LogEventPropertyValue result)
    {
        ArgumentNullException.ThrowIfNull(value);
        ArgumentNullException.ThrowIfNull(propertyValueFactory);

        var propriedades = value.GetType().GetProperties(BindingFlags.Public | BindingFlags.Instance)
            .Where(p => p.CanRead && p.GetIndexParameters().Length == 0)
            .ToList();

        if (propriedades.Count == 0 || !propriedades.Exists(EhSensivel))
        {
            result = null!;
            return false;
        }

        result = new StructureValue(propriedades.Select(p => new LogEventProperty(
            p.Name,
            EhSensivel(p) ? new ScalarValue("***") : propertyValueFactory.CreatePropertyValue(p.GetValue(value), destructureObjects: true))));
        return true;
    }

    private static bool EhSensivel(PropertyInfo propriedade) =>
        Array.Exists(Sensiveis, s => propriedade.Name.Contains(s, StringComparison.OrdinalIgnoreCase));
}
