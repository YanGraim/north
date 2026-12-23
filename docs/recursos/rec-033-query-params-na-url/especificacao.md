# REC-033 — Query params na URL

- **Status:** ✅ Concluído
- **Ideia de origem:** IDEIA-029
- **Criado em:** 2026-12-23
- **Última atualização:** 2026-12-23
- **ADRs:** —

## Visão geral

No cliente de API, a URL e a tabela **Params** são duas vistas da mesma query, como no Postman.

## Requisitos funcionais

| ID | Requisito | Prioridade |
| --- | --- | --- |
| RF-01 | Adicionar, editar, desmarcar ou excluir um param na tabela atualiza a URL | Alta |
| RF-02 | Digitar ou colar uma query na URL atualiza a tabela, sem mexer no texto digitado | Alta |
| RF-03 | Params desmarcados ficam só na tabela e continuam lá quando a URL muda | Alta |
| RF-04 | Requests salvas antes desta versão abrem com os params já na URL e enviam o mesmo | Alta |
| RF-05 | `{{variáveis}}` ficam legíveis na URL; o valor é escapado só no envio | Alta |
| RF-06 | Collections do Postman: importar traz os params desmarcados; exportar leva os marcados na URL | Média |

## Requisitos técnicos

- **Shared:** `src/shared/lib/url-query.ts` concentra leitura, escrita e interpolação da query.
- **Dados:** sem migration. A URL salva leva os params marcados, e `queryParams` só as linhas que não estão nela. Versões antigas do North, que somam `queryParams` à URL, enviam a mesma request sem duplicar; por isso o North Server também não muda.
- **Main:** `build-request` escapa `&`, `#`, `+`, espaço e `%` solto no valor de variáveis dentro da query. Um valor já escapado (`%20`) não é escapado de novo, e `?{{query}}` entra como está.
- **Renderer:** `VariableInput` não dispara `onChange` quando o valor vem de fora. Antes, trocar de aba já marcava a request como editada.

## Critérios de aceite

- [x] Mudar um lado reflete no outro na hora.
- [x] Salvar e reabrir mantém URL e tabela.
- [x] Nenhum param é enviado duas vezes.

## Fora de escopo

- Path variables (`/users/:id`) como no Postman.
- Guardar a posição dos params desmarcados: ao reabrir, eles ficam no fim da tabela.
- Exportar params desmarcados para o Postman.

## Documentação de produto

- Manual: capítulo `api` (extensão).
- What's new: 0.1.68.

## Resultado final

Entregue na 0.1.68. A URL e a tabela Params são duas vistas da mesma query, sem migration e sem mudança no North Server. Homologado pelo usuário em 2026-12-23, no macOS. Arquivos principais: `src/shared/lib/url-query.ts`, `ApiStudioView.tsx`, `VariableInput.tsx`, `build-request.ts`.
