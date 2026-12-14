# REC-028 — Testes

- **Última atualização:** 2026-12-11

## Automatizados

| Arquivo | Cobre |
| --- | --- |
| `src/main/containers/engine-detect.test.ts` | Detecção por sistema; todos os estados sem motor |
| `src/main/containers/docker-cli.test.ts` | Classificação de erro, parse, JSON malformado, argv |
| `src/main/containers/container-service.test.ts` | Agrupamento, limpeza de 7 dias, `BUSY`, remoção, limite, container sumido, timeout |
| `src/main/containers/log-stream.test.ts` | Linhas gigantes, UTF-8 partido, não-UTF-8, cancelamento, fim do stream |
| `src/shared/ipc/containers-surface.test.ts` | Canais e superfície da API |
| `cypress/e2e/containers/*.cy.ts` | Tela com mock: lista agrupada, ações, sem motor, logs, limite |

## Roteiro manual

| # | Passo | Esperado | macOS | Linux | Windows |
| --- | --- | --- | :---: | :---: | :---: |
| 1 | Abrir **Containers** sem nenhum motor | Orientação de instalação do sistema | ⏳ | ⏳ | ⏳ |
| 2 | Colima instalado e parado | Estado "Colima parado" com `colima start` | ⏳ | — | — |
| 3 | Motor rodando com um projeto Compose | Card do projeto + avulsos | ⏳ | ⏳ | ⏳ |
| 4 | Parar / iniciar / reiniciar | Estado muda na lista | ⏳ | ⏳ | ⏳ |
| 5 | Remover container parado | Some da lista após confirmar | ⏳ | ⏳ | ⏳ |
| 6 | `docker rm -f` por fora durante "Parar" | Toast "Container não encontrado", lista atualiza | ⏳ | ⏳ | ⏳ |
| 7 | Abrir logs de um container ruidoso e fechar | Linhas ao vivo; sem `docker logs` órfão após fechar | ⏳ | ⏳ | ⏳ |
| 8 | Limitar memória em 256 MiB | Coluna mostra `/ 256 MiB` | ⏳ | ⏳ | ⏳ |
| 9 | Linux sem grupo `docker` | Estado "Sem permissão" | — | ⏳ | — |
| 10 | Windows sem WSL / WSL sem distro | Estados próprios | — | — | ⏳ |
| 11 | Trocar idioma para en/es | Todos os textos traduzidos | ⏳ | ⏳ | ⏳ |

## Registro

- **2026-12-11 · macOS (Docker Desktop 29.1.2):** detecção, `status`, `list` (projeto Compose `server`) e `stats` rodados contra o motor real pelo `ContainerService` (só leitura). Ações, logs e limite cobertos por Vitest e Cypress com mock; ainda sem roteiro manual no app.
- Linux e Windows: só testes unitários (detecção e classificação de erro); roteiro manual pendente.
