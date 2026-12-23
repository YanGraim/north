# Plano — REC-033 Query params na URL

- **Criado em:** 2026-12-23
- **Última atualização:** 2026-12-23
- **Esforço do agente:** ⚡ Low

## Etapas

| # | Etapa | Camada | Status |
| --- | --- | --- | --- |
| 1 | `url-query` + Vitest | shared | ✅ |
| 2 | Interpolação da URL no envio; import/export Postman | main / shared | ✅ |
| 3 | Sincronização no `ApiStudioView`; `VariableInput` sem eco | renderer | ✅ |
| 4 | Cypress `api/query-params` | test | ✅ |
| 5 | Manual + what's new (3 idiomas) | docs | ✅ |

## Riscos e mitigações

| Risco | Impacto | Mitigação |
| --- | --- | --- |
| Reescrever a URL enquanto a pessoa digita | Cursor pula, texto some | Ao digitar, a URL nunca é reescrita; só a tabela muda |
| Normalizar queries sensíveis (`?wsdl`, URL pré-assinada) | Request deixa de funcionar | Params não tocados mantêm o texto original |
| Variável com `&` ou `+` dentro da URL | Token cortado | Escape no envio |
