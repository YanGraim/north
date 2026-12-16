# Testes — REC-029 Pipelines de CI/CD

- **Status da homologação:** 🧪 Em testes
- **Início:** 2026-12-16
- **Última atualização:** 2026-12-16

## 1. Validações automatizadas

- [x] `npm run lint`
- [x] `npm run typecheck`
- [x] `npm run test`: parser, cron, executor (camadas, paralelismo, `if`, máscara de secrets) e a migration 028
- [x] `npm run test:e2e`: `cypress/e2e/pipelines/pipelines.cy.ts` (rodar, validar o YAML, secrets)

## 2. Roteiro funcional

| # | Cenário | Plataforma | Resultado esperado | Status |
| --- | --- | --- | --- | :---: |
| CT-01 | Criar um pipeline com 1 job num servidor SSH real e rodar | macOS / Windows / Linux | Passos e log ao vivo, com status Sucesso | ⬜ |
| CT-02 | Job `deploy` com `needs: build` e `runs-on` com 2 servidores | macOS | O build roda primeiro e o deploy roda nos 2 ao mesmo tempo | ⬜ |
| CT-03 | Secret em `${{ secrets.X }}` com `echo` no passo | macOS | O log mostra `***` | ⬜ |
| CT-04 | Passo que falha (`exit 1`) seguido de um passo com `if: always()` | macOS | O seguinte é pulado, o `always()` roda e a execução fica Falhou com notificação | ⬜ |
| CT-05 | Servidor atrás de VPN | macOS / Windows | A VPN sobe sozinha durante a execução | ⬜ |
| CT-06 | Cancelar durante um `sleep 60` | macOS | A execução vira Cancelado | ⬜ |
| CT-07 | `on.schedule` a cada minuto com gatilhos ligados | macOS | Roda sozinho, com notificação | ⬜ |
| CT-08 | `on.poll` e push de um commit novo | macOS | Roda em até `interval-minutes` | ⬜ |
| CT-10 | Template "Deploy de branch com tag" no servidor de dev (`develop`) | macOS | Deploy da API e do front e tag `dev-4-MM-NNN` criada nos 2 repositórios | ⬜ |
| CT-11 | Template "Produção a partir da homologação" num cliente | macOS | Mostra a release, a tag e os hashes; Aprovar cria `prod-…`, faz o backup e faz o checkout na produção | ⬜ |
| CT-12 | Rejeitar a aprovação | macOS | A execução vira Cancelado e nada roda na produção | ⬜ |
| CT-13 | Na aprovação de produção, editar a tag para uma que já existe em outro commit | macOS | O job de tag falha com "already exists on another commit" e nada sobe | ⬜ |
| CT-14 | Execução manual e execução disparada por commit | macOS | A manual mostra o usuário do computador e a do commit mostra o autor e o hash curto | ⬜ |
| CT-09 | Com gatilho ativo, fechar a janela e depois sair (Cmd+Q / Sair) | macOS / Windows / Linux | A janela vai para a bandeja; sair mostra o aviso e Cancelar mantém o app aberto | ⬜ |

## 3. Registro de execução e ajustes

| Data | Apontamento | Ajuste aplicado / arquivos | Status |
| --- | --- | --- | :---: |
| — | Aguardando execução pelo usuário | — | — |
