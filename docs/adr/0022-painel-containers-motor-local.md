# ADR 0022 — Painel de containers sobre o motor Docker local

- **Status:** Aceito
- **Data:** 2026-12-11
- **Recurso:** [REC-028](../recursos/rec-028-painel-containers/especificacao.md)

## Contexto

A IDEIA-026 quer containers dentro do North, mais leves que o Docker Desktop. A fase 1 só usa um motor já instalado: Colima/OrbStack/Docker Desktop no macOS, Docker no WSL2 ou Docker Desktop no Windows, Docker nativo no Linux. É uma superfície nova de sistema: o main passa a executar um CLI externo e a falar com o daemon Docker, que equivale a root na máquina.

Restrições de [docs/06-seguranca.md](../06-seguranca.md): o renderer não acessa SO; nada de shell com texto do usuário; segredos fora de logs.

## Decisões

1. **CLI `docker` com argv, não a API HTTP do socket.** O main chama `docker` por `execFile`/`spawn` com array de argumentos, sem `shell`. O CLI já resolve socket Unix, npipe do Windows, contextos e TLS, e o mesmo código serve ao WSL (`wsl.exe -e docker …`) e, na fase 3, ao SSH. Sem dependência npm nova.
2. **Socket escolhido pelo North via `DOCKER_HOST`.** A detecção (por sistema, ordem fixa na especificação) define `DOCKER_HOST=unix://…` para o processo filho; o app GUI do macOS não herda o `PATH` do shell, então o CLI é procurado também em `/opt/homebrew/bin`, `/usr/local/bin`, `~/.orbstack/bin` e no bundle do Docker Desktop.
3. **Ids validados antes do argv.** Só `^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$`; nada que comece com `-`. Limite de memória é inteiro em bytes numa faixa fixa.
4. **Erros como códigos.** O main classifica stderr/exit em códigos (`ENGINE_NOT_FOUND`, `DAEMON_NOT_RUNNING`, `PERMISSION_DENIED`, …); o renderer traduz. Nenhum texto em português no main.
5. **Logs em `MessagePort` dedicado.** Cada painel de logs abre um `MessageChannelMain`; fechar a porta ou o painel mata o `docker logs -f`. Linhas com teto de 64 KiB e decodificação UTF-8 tolerante. Os bytes não passam pelo log do North.
6. **Stats por polling curto** (`docker stats --no-stream`, 3 s, só com a tela aberta) em vez de stream contínuo: menos processos vivos e nada para vazar ao sair da tela.
7. **Uma ação por container por vez** (trava no main), para não intercalar `stop` e `rm`.

## Alternativas consideradas

- **Cliente HTTP do Docker Engine (dockerode ou `http` sobre socket):** dependência nova, npipe/WSL/SSH exigiriam três transportes. Pode voltar se o CLI virar gargalo.
- **Embutir um motor (Lima/WSL) já na fase 1:** instalação pesada e privilégios; fica para a fase 2 com ADR próprio.
- **Stats por `docker stats` contínuo:** processo vivo por tela e parse incremental de TTY; polling é suficiente.

## Consequências

- Exige o CLI `docker` instalado (vem com Colima via Homebrew, OrbStack, Docker Desktop e pacotes Linux). Sem CLI, a tela orienta a instalação.
- Quem acessa o North já tem o mesmo poder que o usuário tem no shell; o North não eleva privilégio (sem `sudo`, sem mexer em grupo).
- Fases 2 (provisionar motor, auto-stop) e 3 (Docker remoto via SSH) reutilizam a camada de comando trocando só o prefixo do argv.
