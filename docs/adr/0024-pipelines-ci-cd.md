# ADR 0024 — Pipelines de CI/CD com runner no app

- **Status:** Proposto
- **Data:** 2026-12-15
- **Origem:** [REC-029](../recursos/rec-029-pipelines-ci-cd/especificacao.md)

## Contexto

O deploy em servidores internos, atrás de VPN, fica fora do alcance de runners na nuvem. O North já tem as conexões SSH, o cofre, a VPN e os workflows simples, mas não tem pipelines declarativos com jobs, dependências, logs e histórico. Executar comandos remotos de forma automática (por agendamento ou polling) é uma superfície nova de segurança.

## Decisões

1. **Formato YAML no estilo do GitHub Actions**, com um subconjunto: `name`, `on` (`manual`, `schedule` com cron, `poll` de repositório Git), `env`, `jobs.<id>.runs-on` (nome ou id de conexão SSH, ou uma lista delas), `needs`, `steps[].name`, `run`, `env`, `if: failure()|success()|always()`, `timeout-minutes` e `continue-on-error`. O arquivo é validado com Zod no main. Sem `uses:` e sem marketplace.
2. **O runner é o processo main do app desktop.** Os steps rodam via ssh2 `exec` na conexão do `runs-on`, reaproveitando o `buildSshConnectConfig`, a confirmação de chave do host e a reserva de VPN. Jobs sem `needs` entre si rodam em paralelo, com limite configurável (padrão 4).
3. **`${{ secrets.X }}` são resolvidos só no main**, a partir de credenciais do cofre ligadas ao pipeline. Os valores são mascarados (`***`) no log antes de saírem do main e nunca são gravados no SQLite.
4. **Gatilhos automáticos só existem com o app aberto.** Ao fechar o app (ou sair pela bandeja) com pipelines agendados ou em polling, ou com uma execução em andamento, o North avisa que eles param até a próxima abertura e oferece manter o app na bandeja. Execuções perdidas não são recuperadas em lote: só a próxima janela dispara.
5. **Histórico no SQLite** (migration nova): `pipelines` (com o YAML), `pipeline_runs` e `pipeline_run_steps` (status, duração, exit code e log truncado em 1 MiB por step).
6. **Parâmetros, saídas e aprovação:** `inputs` (pedidos ao rodar, usáveis no `runs-on`), saídas via arquivo `$NORTH_OUTPUT` (`nome=valor`, lidas como `needs.<job>.outputs.<nome>`) e `approval` por job, que pausa a execução até alguém aprovar ou rejeitar. A aprovação pendente vive só em memória: fechar o app cancela a execução.
7. **O executor é um módulo sem Electron** (`src/main/pipelines/engine`), para ser reaproveitado no North Server na fase 2, com webhooks e runner sempre ligado.

## Alternativas consideradas

- **Usar o GitHub Actions com self-hosted runner:** exige instalar um agente em cada servidor e expõe a rede interna a outro serviço.
- **Só no North Server desde o início:** mais robusto, mas deixa de fora quem não tem servidor. A fase 2 cobre esse caso.
- **Scripts shell soltos (workflows atuais):** sem jobs, dependências, paralelismo ou histórico.

## Consequências

- Novos serviço, canais IPC `pipelines:*`, migration e tela de pipelines.
- Execução remota automática passa a existir: o documento `06-seguranca` ganha uma seção sobre ela, e cada pipeline mostra quais conexões toca.
- A dependência `yaml` (eemeli/yaml) entra no main.
