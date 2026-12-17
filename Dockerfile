# Stage 1: Build Angular PWA (SamaritanWeb)
FROM node:22-alpine AS web-build
WORKDIR /src/SamaritanWeb
COPY SamaritanWeb/package*.json ./
RUN npm ci --no-audit --no-fund
COPY SamaritanWeb/ ./
RUN npm run build

# Stage 2: Build .NET 8 API (SamaritanAPI)
FROM mcr.microsoft.com/dotnet/sdk:8.0 AS api-build
WORKDIR /src/SamaritanAPI
COPY SamaritanAPI/SamaritanAPI.csproj ./
RUN dotnet restore
COPY SamaritanAPI/ ./
RUN dotnet publish SamaritanAPI.csproj -c Release -o /app/publish /p:UseAppHost=false

# Stage 3: Final Runtime Image (serves API + SignalR + Angular PWA from one container)
FROM mcr.microsoft.com/dotnet/aspnet:8.0 AS final
WORKDIR /app
EXPOSE 8080
ENV ASPNETCORE_URLS=http://+:8080
ENV ASPNETCORE_ENVIRONMENT=Production
COPY --from=api-build /app/publish ./
COPY --from=web-build /src/SamaritanWeb/dist/samaritan-web/browser ./wwwroot
ENTRYPOINT ["dotnet", "SamaritanAPI.dll"]
