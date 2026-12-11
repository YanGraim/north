# REC-027 — Plano

- **Última atualização:** 2026-12-11

1. `NavRail.tsx` + inserção no `AppShell` (linha: rail | coluna com abas e conteúdo).
2. `Sidebar.tsx`: remover "Visão geral", adicionar busca que abre a paleta.
3. `SessionTabs.tsx`: aba de 2 linhas com faixa do ambiente.
4. `ClientHeader.tsx` usado por `ConnectionListPage` no modo cliente.
5. i18n (pt-BR, en, es), manual (`navigation`) e what's new.
6. Testes: Vitest do helper de rótulos das abas; Cypress existente no `e2e-harness`; verificação manual no app (dev).
