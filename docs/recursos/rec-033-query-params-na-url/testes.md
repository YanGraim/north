# Testes — REC-033 Query params na URL

- **Status da homologação:** ✅ Homologado (macOS)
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
| CT-01 | Editar chave e valor na aba Params | Todas | URL muda na hora | ✅ |
| CT-02 | Desmarcar e marcar um param | Todas | Sai e volta para a URL; a linha continua na tabela | ✅ |
| CT-03 | Colar uma URL com `?a=1&b=2` | Todas | Tabela preenchida | ✅ |
| CT-04 | Abrir uma request antiga com params e enviar | Todas | URL completa; resposta igual à de antes | ✅ |
| CT-05 | Salvar, fechar e reabrir | Todas | URL e tabela iguais, sem param repetido | ✅ |
| CT-06 | Param com `{{variável}}` | Todas | Variável aparece na URL e é resolvida no envio | ✅ |

## 3. Registro de execução e ajustes

| Data | Apontamento | Ajuste aplicado / arquivos | Status |
| --- | --- | --- | :---: |
| 2026-12-23 | Aprovado pelo usuário no app em modo dev | — | ✅ Aprovado |
