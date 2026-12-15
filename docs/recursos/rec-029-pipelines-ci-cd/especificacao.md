# REC-029 — Pipelines de CI/CD

- **Status:** 🔄 Em desenvolvimento
- **Ideia de origem:** IDEIA-027
- **Criado em:** 2026-12-15
- **Última atualização:** 2026-12-15
- **ADRs:** [ADR 0024](../../adr/0024-pipelines-ci-cd.md)

## Visão geral

Pipelines em YAML no estilo do GitHub Actions, executados pelo próprio North (o app é o runner) nas conexões SSH cadastradas, para build e deploy em infraestrutura interna.

## Requisitos funcionais

| ID | Requisito | Prioridade |
| --- | --- | --- |
| RF-01 | Criar e editar um pipeline em editor YAML, com validação, erro na linha e autocomplete de conexões e secrets | Alta |
| RF-02 | Executar manualmente; `runs-on` aceita uma conexão ou uma lista delas | Alta |
| RF-03 | Jobs com `needs`: em sequência ou em paralelo | Alta |
| RF-04 | Tela de execução com jobs e steps, status, duração e log ao vivo por step | Alta |
| RF-05 | `secrets` vindos do cofre e mascarados no log | Alta |
| RF-06 | Histórico de execuções, com log, quem disparou e o gatilho | Alta |
| RF-07 | Gatilhos `schedule` (cron) e `poll` (commit novo numa branch) | Média |
| RF-08 | Aviso ao fechar o app quando há gatilhos ativos ou uma execução em andamento, com a opção de manter na bandeja | Alta |
| RF-09 | Cancelar uma execução; `timeout-minutes`, `continue-on-error` e `if` | Média |
| RF-10 | Notificação do sistema ao terminar (sucesso ou falha) | Média |

## Requisitos técnicos

- **Main:** `pipelines/engine` (parser, plano de execução e executor, sem Electron), `PipelineService`, scheduler (cron e polling) e o hook de `before-quit` para o aviso.
- **IPC:** `pipelines:list|get|save|delete|run|cancel|runs|run-detail` e o evento `pipelines:run-event`, com o log em stream.
- **Renderer:** `features/pipelines` (lista, editor e tela de execução), com hooks do TanStack Query.
- **Dados:** migration com `pipelines`, `pipeline_runs` e `pipeline_run_steps`. Os pipelines entram no export/import; os logs, não.
- **Segurança:** os secrets só existem no main e são mascarados antes do IPC. Antes de salvar, o pipeline mostra as conexões que vai tocar. Ver a ADR 0024.

## Interface / UX

- Item **Pipelines** na barra lateral. A lista mostra o último status, o gatilho e o botão Rodar.
- O editor mostra o YAML à esquerda e o grafo dos jobs à direita.
- A tela de execução segue o modelo do Actions: jobs na lateral e os steps expansíveis com o log.
- Estados de vazio, de carregando e de erro, e i18n em pt-BR, en e es.

## Critérios de aceite

- [ ] O exemplo de deploy com 2 jobs (`build` → `deploy` em 2 servidores) roda e mostra o log ao vivo.
- [ ] Um secret nunca aparece em claro no log, no SQLite nem no renderer.
- [ ] Um gatilho agendado dispara com o app aberto, e fechar o app com o gatilho ativo mostra o aviso.
- [ ] Funciona no macOS, no Windows e no Linux.

## Fora de escopo

- `uses:` e marketplace de actions, artefatos entre jobs, matrix e containers por job.
- Webhooks e o runner no North Server (fase 2).

## Documentação de produto

- Manual: capítulo novo `pipelines`.
- What's new: sim, na versão em que for lançado.
