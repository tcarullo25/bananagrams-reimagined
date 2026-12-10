# One image: the React client is built into the server's wwwroot, and the ASP.NET Core server serves
# both the pages and the game hub. Rooms live in memory, so run exactly one instance.

# 1. Client
FROM node:22-alpine AS client
WORKDIR /repo/client
COPY client/package.json client/package-lock.json ./
RUN npm ci
COPY client/ ./
# vite.config.ts writes the build to ../src/TileParty.Server/wwwroot
RUN mkdir -p /repo/src/TileParty.Server && npm run build

# 2. Server
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS server
WORKDIR /repo
COPY TileParty.slnx ./
COPY src/ src/
COPY data/ data/
COPY --from=client /repo/src/TileParty.Server/wwwroot src/TileParty.Server/wwwroot
RUN dotnet publish src/TileParty.Server -c Release -o /app

# 3. Runtime
FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
COPY --from=server /app ./
# The aspnet base image already listens on port 8080 (ASPNETCORE_HTTP_PORTS). Health: GET /healthz.
ENV DOTNET_CLI_TELEMETRY_OPTOUT=1
EXPOSE 8080
# Solitaire leaderboard file. On Cloud Run it lasts only while the server runs (see HOSTING.md).
RUN mkdir -p /data && chown app /data
ENV TileParty__LeaderboardPath=/data/leaderboard.json
USER app
ENTRYPOINT ["dotnet", "TileParty.Server.dll"]
