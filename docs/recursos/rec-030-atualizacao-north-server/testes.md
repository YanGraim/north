# REC-030 — Testes

- **Última atualização:** 2026-12-17

| ID | Cenário | Como verificar |
| --- | --- | --- |
| CT-01 | Rotas: admin vê versões; membro recebe 403 | `server/src/server-update.test.ts` |
| CT-02 | Só a última release é aceita; versão com shell é recusada; auditoria registrada | idem |
| CT-03 | Sem heartbeat do updater ou com atualização em andamento → 409 | idem |
| CT-04 | Updater: backup, pull da imagem fixa, `.env` trocado | `server/src/updater.test.ts` |
| CT-05 | Updater: API nova não saudável → banco restaurado e imagem anterior | idem |
| CT-06 | Updater: download falha → nada muda; pedido inválido ignorado | idem |
| CT-07 | App: admin vê versão e atualiza com confirmação; membro não vê | `cypress/e2e/workspaces/server-update.cy.ts` |
| CT-08 | Manual: release publica as imagens no `ghcr.io` | Actions → Release, job `server-image` |
| CT-09 | Manual: primeira instalação do updater no VPS e um clique em **Atualizar** | `server/deploy/README.md` |
