# ADR 0025 — Atualização automática do North Server

- **Status:** Proposto
- **Data:** 2026-12-17
- **Origem:** [REC-030](../recursos/rec-030-atualizacao-north-server/especificacao.md)

## Contexto

O app desktop se atualiza sozinho (electron-updater + release no GitHub). O North Server, não: a cada versão alguém monta a imagem no Mac, copia o `.tar.gz` para o VPS e roda o backup, o `docker load` e o restart à mão (pacote `update-X.Y.Z` com `ATUALIZAR.md`). É lento, fácil de errar e deixa o servidor para trás das versões do app, o que quebra recursos que dependem do servidor (ex.: migration 012 dos pipelines).

## Decisões

1. **Mesma versão do app.** A imagem do servidor passa a ter o número da release do North (`0.1.66`), gravado na imagem (`NORTH_SERVER_VERSION`) e devolvido em `/api/v1/info`. A numeração própria antiga (0.2.0–0.5.0) termina aqui.
2. **Imagens no GitHub Container Registry.** O `release.yml` publica `ghcr.io/yangraim/north-server:<X.Y.Z>` e `:latest` (amd64 e arm64) e `ghcr.io/yangraim/north-updater`, antes do rascunho da release. Os pacotes precisam ser **públicos** no GitHub (uma vez, em Packages → Settings), para o servidor baixar sem credencial.
3. **Um container separado com o socket do Docker.** A API **nunca** acessa o Docker. O `north-updater` (imagem `docker:cli` + `bash` + `jq`, sem rede própria: `network_mode: none`) é o único com `/var/run/docker.sock`. Os dois conversam por um volume (`north-updates`): a API grava `request.json` com a versão; o updater grava `status.json` (estado, passo, mensagem e um heartbeat).
4. **Só a última release, só da imagem fixa.** A API aceita só a versão que é a última release do GitHub (consultada com cache de 1 h) e só de admin, com auditoria (`server.update`). O updater valida `X.Y.Z` de novo e só baixa `ghcr.io/yangraim/north-server:<versão>`; não há como pedir outra imagem ou tag.
5. **Backup, download com novas tentativas e rollback.** Ordem: `pg_dump` (guarda os 5 últimos em `/root/north-backups`) → `docker pull` (até 20 tentativas, por causa da rede da Locaweb) → troca `NORTH_IMAGE`/`NORTH_VERSION` no `.env` e sobe só a API → espera o healthcheck. Se a API nova não ficar saudável, restaura o banco do backup, volta a imagem anterior e marca a atualização como falha. Se o backup ou o download falham, nada é alterado.
6. **Botão no app para admins.** Em Ajustes → organização, admins veem a versão do servidor, a disponível e o botão **Atualizar**, com confirmação e acompanhamento. Sem o updater instalado, o app só avisa que há versão nova (atualização manual).
7. **O pacote manual continua** como plano B (e para a primeira instalação do updater).

## Alternativas consideradas

- **Watchtower atualizando sozinho:** troca a imagem sem backup, sem rollback do banco e sem ninguém decidir a hora.
- **Socket do Docker na própria API:** qualquer falha na API viraria root no host.
- **Desktop atualizando por SSH:** depende de quem clica ter SSH de root no VPS.

## Consequências

- Atualizar o servidor vira um clique, com backup e volta automática.
- Nova superfície: um container com o socket do Docker (equivalente a root no host). Mitigado por não ter rede, não expor portas, aceitar só um arquivo com uma versão validada e uma imagem fixa.
- O servidor faz uma chamada de saída a `api.github.com` (no máximo 1 por hora).
- Instalação do updater é manual uma vez (novo `docker-compose.yml` de `server/deploy/`).
