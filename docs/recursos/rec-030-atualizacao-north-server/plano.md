# REC-030 — Plano

- **Última atualização:** 2026-12-17

1. `server/src/routes/server-update.ts`: `GET/POST /api/v1/admin/server-update`, consulta da última release, auditoria `server.update`.
2. `server/updater/` (`Dockerfile`, `updater.sh`): backup → pull → restart → healthcheck → rollback.
3. `server/Dockerfile`: `NORTH_SERVER_VERSION` na imagem; `server/deploy/` com o compose de produção (API, banco, Caddy, updater).
4. `.github/workflows/release.yml`: job `server-image` publicando no `ghcr.io`.
5. Desktop: IPC `workspaces:server-update` e `workspaces:start-server-update`; bloco em Ajustes → organização.
6. Testes: rotas (PGlite), updater com `docker` falso, Cypress do botão.
7. Manual (`organization.md`) nos 3 idiomas, `06-seguranca`, what's new.
