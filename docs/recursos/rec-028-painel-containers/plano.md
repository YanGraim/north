# REC-028 — Plano

- **Última atualização:** 2026-12-11

## Fase 1 — Painel sobre o motor local (este PR)

1. **Docs:** especificação, plano, testes e ADR 0022.
2. **TDD (Vitest), antes da implementação:**
   - `engine-detect.test.ts`: cada sistema × cada estado (sem motor, Colima parado, socket do OrbStack/Docker Desktop, `DOCKER_HOST`, rootless, WSL ausente, WSL sem distro, `docker` ausente no WSL).
   - `docker-cli.test.ts`: classificação de stderr (permissão, daemon, timeout, container sumido), parse de `ps`/`inspect`/`stats` (JSON malformado, saída vazia, inspect parcial com exit 1), argv sem interpolação.
   - `container-service.test.ts`: agrupamento por Compose, grupo de 7 dias, trava por container (`BUSY`), remoção de rodando, limite de memória fora da faixa, container removido no meio.
   - `log-stream.test.ts`: linhas enormes, UTF-8 partido entre chunks, bytes inválidos, cancelamento, fim do processo.
   - `containers-surface.test.ts`: canais e chaves da API.
3. **Shared:** tipos e schemas (`src/shared/types/containers.ts`), canais e contrato.
4. **Main:** `src/main/containers/*` + `src/main/ipc/containers.ts`, registro em `handlers.ts`, encerramento dos streams de log ao sair.
5. **Preload:** `window.north.containers` com `openLogs(containerId, onPort)`.
6. **Renderer:** `features/containers/ContainersPage.tsx` (+ lista, painel de logs, diálogo de limite), hook `use-containers.ts`, i18n nos 3 locales, sidebar e paleta.
7. **Produto:** capítulo do manual `containers` + what's new da próxima versão nos 3 idiomas.
8. **E2E:** cenário `app` com `window.north.containers` mockado; specs em `cypress/e2e/containers/`.
9. **Validação:** `lint`, `typecheck`, `test`, `test:e2e`; teste manual no macOS (o Mac de desenvolvimento).

## Fase 2 — Motor leve provisionado (PR futuro)

- macOS: instalar/checar Colima (Homebrew), `colima start --vm-type vz --vz-rosetta --memory N --cpu N --disk N` com perfil `north`.
- Windows: distro WSL dedicada (`wsl --import`), `dockerd` como serviço, `.wslconfig` com `autoMemoryReclaim=gradual` (com consentimento, é arquivo do usuário).
- Linux: só orientação (o Docker nativo já é leve).
- Auto-stop após inatividade (timer no main, configurável) e auto-start ao abrir a tela.
- ADR complementar para instalação de dependência e edição de `.wslconfig`.

## Fase 3 — Docker remoto via SSH (PR futuro)

- Seletor de alvo (Local | conexões SSH). O main abre exec `docker …` pela sessão SSH existente (mesmo vault, mesma VPN da conexão).
- Mesmos códigos de erro + `REMOTE_UNREACHABLE`.
