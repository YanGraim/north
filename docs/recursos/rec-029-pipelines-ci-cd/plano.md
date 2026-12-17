# Plano — REC-029 Pipelines de CI/CD

- **Criado em:** 2026-12-15
- **Última atualização:** 2026-12-15
- **Esforço do agente:** 🧠 High

## Etapas

| # | Etapa | Camada | Status |
| --- | --- | --- | --- |
| 1 | Schema Zod do YAML + parser + plano de jobs (DAG) | shared/main | ✅ |
| 2 | Executor SSH (exec, paralelismo, cancelamento, timeout, máscara de secrets) | main | ✅ |
| 3 | Migration + repositórios (pipelines, runs, steps) | main | ✅ |
| 4 | Contrato IPC + handlers + preload | shared/main/preload | ✅ |
| 5 | Lista, editor YAML e tela de execução | renderer | ✅ |
| 6 | Scheduler (cron/poll) + aviso ao fechar + notificação | main/renderer | ✅ |
| 7 | Testes (Vitest do engine, Cypress das telas) | test | ✅ |
| 8 | Manual + what's new (3 idiomas), 06-seguranca | docs | ✅ |
| 9 | Fase 2: executor no North Server + webhooks | server | ⬜ |

## Riscos e mitigações

| Risco | Impacto | Mitigação |
| --- | --- | --- |
| Vazar um secret no log | Alto | Máscara aplicada no main, antes do IPC e da gravação, e teste dedicado |
| Deploy automático indesejado | Alto | Gatilhos desligados por padrão e conexões visíveis antes de salvar |
| Gatilho perdido com o app fechado | Médio | Aviso ao fechar, opção da bandeja e fase 2 no servidor |

## Notas de implementação

- O parser e o cron ficam em `src/shared/lib/pipeline-yaml.ts` e `cron.ts`. O editor valida ao vivo com o mesmo código do main.
- O executor (`src/main/services/pipelines/pipeline-runner.ts`) não depende do Electron e recebe `openTarget` por injeção: está pronto para a fase 2 no North Server.
- `runs-on` resolve pelo id ou pelo nome da conexão no workspace ativo. Um nome repetido exige usar o id.
- As mensagens de validação têm `code` e são traduzidas no renderer (`pipelines.issues.*`).
- Migration 028: `pipelines`, `pipeline_runs` e `pipeline_run_steps`.
