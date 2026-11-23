FROM mcr.microsoft.com/dotnet/sdk:10.0-alpine AS build
WORKDIR /src
COPY Directory.Build.props ClezarERP.slnx ./
COPY src/ClezarERP.Domain/*.csproj src/ClezarERP.Domain/
COPY src/ClezarERP.Application/*.csproj src/ClezarERP.Application/
COPY src/ClezarERP.Infra/*.csproj src/ClezarERP.Infra/
COPY src/ClezarERP.Api/*.csproj src/ClezarERP.Api/
RUN dotnet restore src/ClezarERP.Api/ClezarERP.Api.csproj
COPY src/ src/
RUN dotnet publish src/ClezarERP.Api/ClezarERP.Api.csproj -c Release -o /app --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:11.0-alpine
WORKDIR /app
COPY --from=build /app .
ENV ASPNETCORE_URLS=http://+:8080
# Pasta de dados da plataforma (volume em produção): a aplicação, que roda sem root, precisa poder gravar nela.
RUN mkdir /dados && chown $APP_UID /dados
USER $APP_UID
EXPOSE 8080
ENTRYPOINT ["dotnet", "ClezarERP.Api.dll"]
