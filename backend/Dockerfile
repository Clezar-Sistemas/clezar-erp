# O SDK roda no processador de quem constrói e gera para o de destino: emulado, o .NET é lento e costuma falhar (ADR 0028).
FROM --platform=$BUILDPLATFORM mcr.microsoft.com/dotnet/sdk:10.0-alpine AS build
ARG TARGETARCH
WORKDIR /src
COPY Directory.Build.props ClezarERP.slnx ./
COPY src/ClezarERP.Domain/*.csproj src/ClezarERP.Domain/
COPY src/ClezarERP.Application/*.csproj src/ClezarERP.Application/
COPY src/ClezarERP.Infra/*.csproj src/ClezarERP.Infra/
COPY src/ClezarERP.Api/*.csproj src/ClezarERP.Api/
RUN dotnet restore src/ClezarERP.Api/ClezarERP.Api.csproj -a $TARGETARCH
COPY src/ src/
RUN dotnet publish src/ClezarERP.Api/ClezarERP.Api.csproj -c Release -o /app --no-restore -a $TARGETARCH --self-contained false

FROM mcr.microsoft.com/dotnet/aspnet:10.0-alpine
WORKDIR /app
COPY --from=build /app .
ENV ASPNETCORE_URLS=http://+:8080
# Pasta de dados da plataforma (volume em produção): a aplicação, que roda sem root, precisa poder gravar nela.
RUN mkdir /dados && chown $APP_UID /dados
USER $APP_UID
EXPOSE 8080
ENTRYPOINT ["dotnet", "ClezarERP.Api.dll"]
