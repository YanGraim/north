# REC-027 — Testes

- **Última atualização:** 2026-12-11

| # | Cenário | Como verificar | Resultado |
| --- | --- | --- | --- |
| 1 | Rail navega e volta ao Painel a partir de uma sessão | Harness: sessão SSH aberta, clicar Histórico | ✅ |
| 2 | Busca abre a paleta | Clicar na busca do painel | ✅ |
| 3 | Abas mostram cliente · ambiente | Abrir conexão (harness, ambiente lab) | ✅ (faixa de produção pendente no app real) |
| 4 | Abas de ambiente filtram | Tela do cliente, alternar abas | ✅ |
| 5 | Sem overflow | 1280×720 e 1024×600, todas as rotas do rail | ✅ |
| 6 | Suítes | lint, typecheck, test, test:e2e | ✅ exceto 1 e2e que já falhava na develop (mock sem `onProgress`) |
