# Testes — REC-034 Itens do menu lateral

- **Status da homologação:** 🧪 Em testes
- **Início:** 2026-12-23
- **Última atualização:** 2026-12-23

## 1. Validações automatizadas

- [x] `npm run lint`
- [x] `npm run typecheck`
- [x] `npm run test`
- [x] `npm run test:e2e`

## 2. Roteiro funcional

| # | Cenário | Plataforma | Resultado esperado | Status |
| --- | --- | --- | --- | :---: |
| CT-01 | Desligar **Agentes** em Ajustes → Aparência | Todas | Some do menu na hora | ⬜ |
| CT-02 | Fechar e abrir o North | Todas | Continua escondido | ⬜ |
| CT-03 | Botão direito no menu lateral e marcar de novo | Todas | Volta no mesmo lugar | ⬜ |
| CT-04 | Trocar de workspace | Todas | Mesma escolha | ⬜ |

## 3. Registro de execução e ajustes

| Data | Apontamento | Ajuste aplicado / arquivos | Status |
| --- | --- | --- | :---: |
| 2026-12-23 | Funcional; a escolha dos itens poderia ser mais bonita | Cartões com ícone e olho em Ajustes; ícones no menu de contexto (`SettingsPage.tsx`, `NavRail.tsx`) | 🧪 Aguardando nova conferência |
| 2026-12-23 | Cartões não agradaram | Lista com ícone e chave por linha, escolhida entre três opções (`SettingsPage.tsx`) | 🧪 Aguardando nova conferência |
