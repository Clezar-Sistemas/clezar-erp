using System.Collections.Concurrent;
using Serilog.Core;
using Serilog.Events;

namespace ClezarERP.Tests.Infra;

public sealed class LogsCapturados : ILogEventSink
{
    private readonly ConcurrentQueue<LogEvent> _eventos = new();

    public IReadOnlyList<LogEvent> Eventos => [.. _eventos];

    public void Emit(LogEvent logEvent) => _eventos.Enqueue(logEvent);

    /// <summary>Tudo que foi logado, já renderizado, para procurar vazamentos.</summary>
    public string Texto => string.Join('\n', Eventos.Select(e => e.RenderMessage() + " " + string.Join(' ', e.Properties.Select(p => p.Key + "=" + p.Value))));
}
