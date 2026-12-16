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
8. **Paridade com o North Server (2026-12-16):** num workspace de organização, o servidor guarda os pipelines (YAML), os secrets (selados com a chave mestra, como os segredos da organização), o histórico das execuções com quem rodou e as versões lidas nos servidores. A execução continua saindo do desktop de quem dispara, pela VPN e pelas conexões dessa pessoa (ADR 0018 §5). Só admins editam pipelines e secrets; qualquer membro roda, e o `runs-on` só alcança as conexões que ele enxerga. Para o time não disparar N vezes, o primeiro North aberto reivindica cada minuto de `schedule` e cada commit de `poll` no servidor. O nome de quem rodou vem da conta logada; num disparo por commit, `autor do commit · conta que executou`.
9. **Versões nos servidores:** cada conexão SSH pode acompanhar pastas git (ex.: `/var/www/html/wms-api`). O North lê a tag em `HEAD`, o commit curto e a branch com comandos só de leitura (`git rev-parse`, `git tag --points-at`, `git symbolic-ref`) ao abrir SSH na conexão (no máximo a cada 5 min), depois de um pipeline com sucesso que a tocou e no botão de atualizar. A leitura fica no workspace (SQLite ou servidor), então o time vê a última sem precisar de VPN.
7. **O executor é um módulo sem Electron** (`src/main/pipelines/engine`), para ser reaproveitado no North Server na fase 2, com webhooks e runner sempre ligado.

## Alternativas consideradas

- **Usar o GitHub Actions com self-hosted runner:** exige instalar um agente em cada servidor e expõe a rede interna a outro serviço.
- **Só no North Server desde o início:** mais robusto, mas deixa de fora quem não tem servidor. A fase 2 cobre esse caso.
- **Scripts shell soltos (workflows atuais):** sem jobs, dependências, paralelismo ou histórico.

## Consequências

- Novos serviço, canais IPC `pipelines:*`, migration e tela de pipelines.
- Execução remota automática passa a existir: o documento `06-seguranca` ganha uma seção sobre ela, e cada pipeline mostra quais conexões toca.
- A dependência `yaml` (eemeli/yaml) entra no main.
