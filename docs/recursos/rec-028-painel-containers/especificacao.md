# REC-028 — Painel de containers

- **Status:** 🔄 Em desenvolvimento
- **Ideia de origem:** IDEIA-026
- **Criado em:** 2026-12-11
- **Última atualização:** 2026-12-11
- **ADRs:** [0022](../../adr/0022-painel-containers-motor-local.md)

## Visão geral

Tela **Containers** dentro do North para quem roda containers na própria máquina sem abrir o Docker Desktop. O North detecta o motor Docker-compatível local de cada sistema (Colima, OrbStack ou Docker Desktop no macOS; Docker no WSL2 ou Docker Desktop no Windows; Docker nativo no Linux), lista os containers agrupados por projeto Compose e permite iniciar, parar, reiniciar, remover, ver logs ao vivo, CPU/memória e limitar memória. Containers parados há mais de 7 dias aparecem num grupo de limpeza.

A fase 1 (esta entrega) só **usa** um motor já instalado. Provisionar o motor leve com limites e auto-stop (fase 2) e Docker remoto via conexões SSH (fase 3) ficam especificados aqui e entram em PRs futuros.

Referência visual: artefato "North — nova interface", quadro **6 · Containers**.

## Requisitos funcionais

| ID | Requisito | Fase | Prioridade |
| --- | --- | :---: | --- |
| RF-01 | Rota `/containers` e entrada na navegação (sidebar + paleta de comandos; item no rail fixo quando o REC-027 entrar) | 1 | Alta |
| RF-02 | Detectar o motor local por sistema: macOS → `DOCKER_HOST`, Colima (`~/.colima/default/docker.sock`), OrbStack (`~/.orbstack/run/docker.sock`), Docker Desktop (`~/.docker/run/docker.sock`), `/var/run/docker.sock`; Linux → `DOCKER_HOST`, `/var/run/docker.sock`, rootless (`$XDG_RUNTIME_DIR/docker.sock`); Windows → `docker.exe` (Docker Desktop, npipe) ou `wsl.exe -e docker` | 1 | Alta |
| RF-03 | Sem motor, mostrar estado vazio com orientação de instalação por sistema (Colima no macOS, Docker no WSL2 no Windows, pacote `docker` no Linux) e botão **Verificar de novo** | 1 | Alta |
| RF-04 | Motor encontrado mas parado (daemon, Colima ou WSL) → estado próprio com o comando para subir (`colima start`, `wsl`, `sudo systemctl start docker`) | 1 | Alta |
| RF-05 | Sem permissão no socket (Linux) → estado próprio com a orientação do grupo `docker` | 1 | Alta |
| RF-06 | Listar todos os containers (rodando e parados) com nome, imagem, estado, portas e limite de memória, agrupados pelo rótulo `com.docker.compose.project`; os sem projeto ficam em **Avulsos** | 1 | Alta |
| RF-07 | Grupo **Parados há mais de 7 dias** (pelo `State.FinishedAt`) com ação **Remover todos** (confirmação com a quantidade) | 1 | Média |
| RF-08 | Ações por container: iniciar, parar, reiniciar, remover (remover pede confirmação; remover rodando exige parar antes) | 1 | Alta |
| RF-09 | Ação em andamento bloqueia outra ação no mesmo container (botões desabilitados no renderer, `BUSY` no main) | 1 | Alta |
| RF-10 | CPU % e memória (uso / limite) dos containers rodando, atualizados a cada 3 s enquanto a tela está aberta | 1 | Média |
| RF-11 | Logs ao vivo do container num painel (últimas 500 linhas + acompanhamento), em `MessagePort` dedicado; fechar o painel encerra o processo de logs | 1 | Alta |
| RF-12 | Limite de memória por container (`docker update --memory`), entre 6 MiB e 1 TiB | 1 | Média |
| RF-13 | Erros como códigos tipados traduzidos no renderer (pt-BR, en, es) | 1 | Alta |
| RF-14 | Provisionar o motor leve: no macOS `colima start --vm-type vz --memory N --cpu N`; no Windows uma distro WSL dedicada com `dockerd` e `autoMemoryReclaim=gradual` no `.wslconfig` | 2 | Média |
| RF-15 | Desligar o motor após N minutos sem container rodando (padrão 15) e ligar ao abrir a tela ou iniciar um container | 2 | Média |
| RF-16 | Limites globais do motor (CPU, memória, disco) editáveis na tela | 2 | Baixa |
| RF-17 | Docker remoto: escolher uma conexão SSH existente e usar `docker` pelo `ssh` do North (sem expor o socket), com a mesma tela | 3 | Média |

## Requisitos técnicos

- **Main:** `src/main/containers/` — `engine-detect.ts` (detecção por sistema, dependências injetáveis), `docker-cli.ts` (montagem de argv, classificação de erro, parse), `container-service.ts` (casos de uso, trava por container, limpeza), `log-stream.ts` (linhas com teto de tamanho, decodificação UTF-8 tolerante). Handlers em `src/main/ipc/containers.ts`.
- **Acesso ao Docker:** pelo CLI `docker` com `execFile`/`spawn` e **argv em array** (nunca shell), `DOCKER_HOST` apontando para o socket detectado, `timeout` e `maxBuffer`. No Windows sem `docker.exe`, `wsl.exe -e docker …`. Ver ADR 0022.
- **IPC:** canais `containers:*` seguindo a regra `ipc`; respostas `{ ok: true, … } | { ok: false, code }`; logs por `MessagePort` (`containers:logs-port`).
- **Validação:** ids de container validados por regex (`^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$`) antes de entrar no argv; um id começando com `-` nunca vira flag.
- **Renderer:** `features/containers/`, hook `use-containers.ts`, TanStack Query (lista, stats com `refetchInterval`), textos via i18n.
- **Dados:** sem migration. Nada é persistido na fase 1.
- **Segurança:** sem segredos; logs do container não vão para o log do North; o main não expõe o socket ao renderer.
- **Plataformas:** macOS, Linux e Windows (regra `cross-platform-required`).

## Códigos de erro

| Código | Quando |
| --- | --- |
| `ENGINE_NOT_FOUND` | Nenhum CLI/socket encontrado, ou `docker` ausente no WSL |
| `COLIMA_STOPPED` | Colima instalado mas socket ausente ou daemon inacessível |
| `DAEMON_NOT_RUNNING` | CLI encontrado e daemon não responde |
| `PERMISSION_DENIED` | Socket sem permissão para o usuário |
| `WSL_NOT_INSTALLED` | Windows sem `wsl.exe` e sem `docker.exe` |
| `WSL_NOT_RUNNING` | WSL sem distribuição instalada/ativa |
| `TIMEOUT` | Comando passou do tempo (30 s ações, 10 s leitura) |
| `MALFORMED_OUTPUT` | Saída do CLI não é o JSON esperado |
| `CONTAINER_NOT_FOUND` | Container sumiu (removido por fora) no meio da ação |
| `CONTAINER_RUNNING` | Remover um container rodando |
| `BUSY` | Outra ação já está rodando nesse container |
| `INVALID_INPUT` | Id ou limite fora do formato |
| `UNKNOWN` | Qualquer outra falha (detalhe curto, sem segredo) |

## Interface / UX

- Cabeçalho com nome do motor, versão e contagem (rodando / total); **Atualizar** como ação secundária (ghost).
- Cards `rounded-xl` por projeto Compose, linhas por container com ponto de estado, CPU e memória em `font-mono`, menu de ações.
- Painel lateral de logs com rolagem automática (pausa ao rolar para cima) e botão fechar.
- Estados vazios por código (sem motor, motor parado, sem permissão, WSL), com o comando para copiar.

## Critérios de aceite

1. Com Docker/Colima/OrbStack rodando, `/containers` lista os containers agrupados por projeto em até 2 s.
2. Iniciar, parar, reiniciar e remover refletem na lista sem recarregar a tela.
3. Sem motor, o estado vazio mostra a orientação do sistema atual e nenhuma exceção aparece no console.
4. Remover o container por fora durante uma ação mostra "Container não encontrado" e a lista se atualiza.
5. Logs aparecem em tempo real; fechar o painel encerra o `docker logs -f` (sem processo órfão).
6. Linhas de log gigantes (> 64 KiB) são cortadas com marcador; bytes não-UTF-8 viram `�` sem quebrar o painel.
7. Limite de memória aplicado aparece na coluna de memória.
8. Todos os textos novos existem em pt-BR, en e es.

## Fora de escopo (fase 1)

Criar containers/imagens, `compose up`, exec/terminal no container, volumes e redes, build, registry, Kubernetes.
