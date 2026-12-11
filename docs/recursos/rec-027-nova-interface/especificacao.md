# REC-027 — Nova interface (fase 1: casca do app e tela do cliente)

- **Status:** 🔄 Em desenvolvimento
- **Ideia de origem:** —
- **Criado em:** 2026-12-11
- **Última atualização:** 2026-12-11
- **ADRs:** —
- **Protótipo:** artefato "North — nova interface" (página "Nova interface", telas 1 a 13)

## Visão geral

Reorganiza a navegação do North sem mudar o fluxo de trabalho: escolher o cliente, ver se é produção ou homologação, abrir servidor, banco, API ou portal e conectar, com sessões de vários clientes abertas ao mesmo tempo. A entrega é faseada; este recurso cobre a **fase 1**.

| Fase | Escopo | Recurso |
| --- | --- | --- |
| 1 | Menu lateral fixo (rail), painel de clientes enxuto, abas de sessão com ambiente, cabeçalho do cliente com abas de ambiente | REC-027 (este) |
| 2a | Painel do servidor (caminho, cabeçalho, blocos), barra de topo das sessões com faixa do ambiente, banco em painéis | REC-027 (este) |
| 2b | Cabeçalho comum (VPN, histórico, agentes, ajustes), ajustes em blocos, API em painéis | REC-027 (este) |
| 2c | Conteúdo das telas conforme o protótipo (saúde do servidor, linha do tempo do histórico, quadro de agentes com detalhe) | a registrar |
| 3 | Painel de containers (motor leve por sistema) | IDEIA-026 (exige backend novo) |

## Requisitos funcionais

| ID | Requisito | Prioridade |
| --- | --- | --- |
| RF-01 | Rail fixo à esquerda, visível também durante sessões, com Início, Conexões, Favoritos, VPN, Agentes, Histórico, Terminal local e Ajustes; o item ativo tem fundo elevado e traço de destaque | Alta |
| RF-02 | Clicar num item do rail volta para a aba Painel (se estava numa sessão) e navega para a rota | Alta |
| RF-03 | O painel lateral perde a seção "Visão geral" (foi para o rail) e ganha no topo um campo de busca que abre a paleta de comandos, com o atalho do sistema (⌘K no macOS, Ctrl+K no Windows e no Linux) | Alta |
| RF-04 | Abas de sessão com 2 linhas (nome / cliente · ambiente), faixa superior na cor do ambiente, ícone do tipo e ponto de estado; aba ativa se funde ao conteúdo | Alta |
| RF-05 | Na tela do cliente, cabeçalho grande com nome do cliente e abas sublinhadas por ambiente (com contagem e cor do ambiente) + "Todos"; trocar a aba filtra a lista (parâmetro `env`) | Alta |
| RF-06 | Nada some: todas as rotas, atalhos e diálogos atuais continuam acessíveis | Alta |
| RF-07 | Textos novos nos 3 idiomas | Alta |

## Requisitos técnicos

- **Renderer apenas.** Sem IPC novo, sem migration, sem dependência nova.
- Componentes novos em `src/renderer/src/features/navigation/NavRail.tsx` e `features/connections/ClientHeader.tsx`.
- Rótulo do atalho via `shortcutDisplayLabel` (já respeita a plataforma).
- **Multiplataforma:** o rail fica abaixo da barra de título em todos os sistemas; no macOS os botões de janela continuam à esquerda da titlebar, no Windows e no Linux à direita (sem mudança em `titlebar-layout`).
- **Segurança:** sem impacto.

## Interface / UX

Estilo sóbrio: um único botão primário azul por tela, ambiente como faixa ou sublinhado (vermelho produção, âmbar homologação, verde dev), raios de 8 a 12 px, sem pílulas coloridas em excesso.

## Critérios de aceite

- [ ] Rail visível no Painel e dentro de uma sessão; clicar em Histórico a partir de uma sessão mostra o Histórico
- [ ] Busca do painel abre a paleta; rótulo do atalho correto por sistema
- [ ] Aba de sessão mostra cliente · ambiente e faixa na cor do ambiente; fecha pelo ×
- [ ] Tela do cliente mostra as abas de ambiente; clicar filtra; "Todos" limpa
- [ ] Sem overflow horizontal nem sobreposição em 1280×720 e em 1920×1080
- [ ] lint, typecheck, test e test:e2e verdes
