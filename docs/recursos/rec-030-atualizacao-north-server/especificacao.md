# REC-030 — Atualização automática do North Server

- **Status:** 🔄 Em desenvolvimento
- **Ideia de origem:** — (pedido direto, 2026-12-17)
- **Criado em:** 2026-12-17
- **Última atualização:** 2026-12-17
- **ADRs:** [ADR 0025](../../adr/0025-atualizacao-automatica-north-server.md)

## Visão geral

O North Server passa a ser atualizado como o app: a cada release sai uma imagem no `ghcr.io`, e um admin atualiza o servidor por um botão no app, com backup do banco e rollback automático.

## Requisitos funcionais

| ID | Requisito | Prioridade |
| --- | --- | --- |
| RF-01 | A release publica as imagens `north-server` e `north-updater` no `ghcr.io` com a versão do app | Alta |
| RF-02 | Admins veem em Ajustes a versão do servidor e a última disponível | Alta |
| RF-03 | Botão **Atualizar** com confirmação; acompanha o passo e mostra o resultado | Alta |
| RF-04 | Backup do banco antes, novas tentativas no download e rollback (imagem e banco) se a API nova não subir | Alta |
| RF-05 | Sem o updater instalado, só avisa que há versão nova | Média |
| RF-06 | Membros não veem nem disparam a atualização; cada disparo vai para a auditoria | Alta |

## Fora de escopo

- Atualizar o Postgres ou o Caddy.
- Escolher uma versão antiga (só a última release).
- Atualização automática sem clique.
