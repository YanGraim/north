# REC-034 — Itens do menu lateral

- **Status:** ✅ Concluído
- **Ideia de origem:** IDEIA-030
- **Criado em:** 2026-12-23
- **Última atualização:** 2026-12-23
- **ADRs:** —

## Visão geral

O usuário escolhe quais seções aparecem no menu lateral.

## Requisitos funcionais

| ID | Requisito | Prioridade |
| --- | --- | --- |
| RF-01 | Ajustes → Aparência → **Itens do menu lateral**: liga e desliga Containers, Pipelines, APIs, VPN, Agentes e Histórico | Alta |
| RF-02 | Botão direito no menu lateral abre a mesma escolha | Média |
| RF-03 | Clientes e Ajustes ficam sempre visíveis | Alta |
| RF-04 | A escolha vale por computador, em todos os workspaces, e continua após reiniciar | Alta |

## Requisitos técnicos

- **Renderer:** `hiddenNavItems` na store `north-ui`. Guarda os itens escondidos, então uma seção nova já nasce visível. Itens em `features/navigation/nav-items.ts`.
- Esconder só tira o item do menu: a seção continua funcionando e abre pela busca ou por links.

## Critérios de aceite

- [x] Esconder um item o tira do menu na hora e depois de recarregar.
- [x] Nunca se perde o acesso a Ajustes.

## Fora de escopo

- Reordenar itens.
- Definir os itens pela organização (North Server).

## Documentação de produto

- Manual: capítulo `overview` (extensão).
- What's new: 0.1.68.

## Resultado final

Entregue na 0.1.68. Durante a homologação, a escolha passou de chaves simples para cartões e, por fim, para uma lista com ícones. Homologado pelo usuário em 2026-12-23, no macOS. Arquivos principais: `nav-items.ts`, `hidden-nav-items.ts`, `NavRail.tsx`, `SettingsPage.tsx`.
