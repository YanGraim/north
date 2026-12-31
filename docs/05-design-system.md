# Design system

## Princípios

1. **Dark default** — o tema escuro é o padrão; `light`, `system` e `automatic` (claro das 08:00 às 17:00 no relógio local) via `ui-store.theme` e classes `html.dark` / `html.light`. Ver [REC-001](./recursos/rec-001-modo-aparencia-automatico/especificacao.md).
2. **Densidade útil** — informação acessível sem clutter; painéis com uma função cada.
3. **Tipografia técnica** — a janela usa a família da interface escolhida em Configurações → Fonte do app. O padrão é Inter. Terminal, editores, quadro de log, hosts, portas e atalhos usam a família mono. O padrão é IBM Plex Mono. Ligaduras começam desligadas e valem só no que é mono. Ver [REC-020](./recursos/rec-020-selecao-fontes-aplicacao/especificacao.md) e [REC-007](./recursos/rec-007-fontes-mono-ligaturas/especificacao.md).
4. **Sem cards no hero do produto** — superfícies por hierarquia (background → surface → elevated), não caixas genéricas.
5. **Acessibilidade** — contraste AA, foco visível (`ring` / `focus-visible`), alvos clicáveis ≥ 28–32px.
6. **Accent disciplinado** — só ações primárias, foco e destaques de match; não pintar a UI inteira.

## Tokens

### Cores (dark — default)

| Token               | Valor     | Uso                                      |
| ------------------- | --------- | ---------------------------------------- |
| `background`        | `#0a0e17` | Fundo da janela                          |
| `surface`           | `#0f1520` | Sidebar / painéis                        |
| `surface-elevated`  | `#161d2b` | Hover, itens ativos, menus               |
| `foreground`        | `#e8edf7` | Texto principal                          |
| `muted`             | `#8b97ad` | Texto secundário / metadados             |
| `border`            | `#1e2838` | Divisores sutis                          |
| `accent`            | `#3d8bfd` | Ações primárias / foco / match           |
| `accent-foreground` | `#0a0e17` | Texto sobre accent                       |
| `ring`              | `#3d8bfd` | `focus-visible`                          |

### Cores (light — slate 100)

| Token               | Valor     | Uso                                      |
| ------------------- | --------- | ---------------------------------------- |
| `background`        | `#f1f5f9` | Fundo da janela (slate-100)              |
| `surface`           | `#ffffff` | Sidebar / titlebar / diálogos            |
| `surface-elevated`  | `#e2e8f0` | Hover, itens ativos, inputs, menus       |
| `foreground`        | `#0f172a` | Texto principal (slate-900)              |
| `muted`             | `#475569` | Texto secundário / metadados (slate-600) |
| `border`            | `#cbd5e1` | Divisores (slate-300)                    |
| `accent`            | `#1a56c4` | Ações primárias / foco / match           |
| `accent-foreground` | `#ffffff` | Texto sobre accent                       |
| `ring`              | `#1a56c4` | `focus-visible`                          |

### Tipografia

| Papel                         | Família                                              | Tamanhos típicos                                      |
| ----------------------------- | ---------------------------------------------------- | ----------------------------------------------------- |
| Janela, menus, formulários    | Família da interface (padrão Inter)                  | tamanho em Configurações                              |
| Terminal, código, hosts       | Família mono (padrão IBM Plex Mono)                  | o mesmo tamanho; hosts e atalhos na mesma escala      |

Uppercase + tracking só em **rótulos de seção** (sidebar, form sections, command groups).

### Espaçamento

Escala 4px: `1=4`, `2=8`, `3=12`, `4=16`, `6=24`, `8=32`.  
Headers de painel alinhados em ~48px (`h-12`); nav items e linhas de lista com padding vertical `py-2` / `py-2.5`.

### Raios

`sm=4`, `md=6`, `lg=8` — preferir cantos discretos.

### Motion

Transições padrão `150ms` (`motion-safe:duration-150`). Respeitar `prefers-reduced-motion`.

### Sombras

Mínimas; hierarquia vem de cor de superfície e bordas, não de glow.

## Layout

Três painéis:

1. **Sidebar** — seções do produto (Dashboard, Conexões, Favoritos, Recentes, Histórico) + árvore Cliente → Ambiente → Grupo + Tags; colapsada vira rail de ícones com tooltips
2. **Lista** — conexões do contexto da rota, com breadcrumb, ordenação e botão primário **Nova conexão** sempre visível
3. **Detalhes** — seções Acesso / Organização / Operação / Metadados; ações Editar + Conectar (Parte 6) no header

Titlebar frameless com região de drag. No Windows e no Linux os botões da janela são do North (`WindowControls`: `Button` ghost `icon-xs`, fechar com hover vermelho) e ficam acima dos diálogos. Painéis lista/detalhes redimensionáveis; tamanhos persistidos em `localStorage`.

## Navegação e atalhos

Rotas (HashRouter): `/dashboard`, `/connections`, `/favorites`, `/recents`, `/clients/:clientId`, `/tags/:tagId`, `/history`.  
Search params: `?env=`, `?group=` (filtros da árvore), `?connection=` (seleção compartilhada).

Atalhos (registro em `lib/shortcuts.ts`):

| Atalho | Ação |
| --- | --- |
| `Cmd/Ctrl+K` | Command palette |
| `Cmd/Ctrl+B` | Alternar sidebar |
| `Cmd/Ctrl+N` | Nova conexão |
| `Cmd/Ctrl+W` | Fechar aba de sessão |
| `Cmd/Ctrl+Shift+D` | Duplicar sessão ativa |

## Tipografia (runtime)

A interface usa `appFontFamily` (padrão Inter) e o terminal usa `monoFontFamily` (padrão IBM Plex Mono), ambos na store `north-ui`. `useCodeFontEffect` publica a interface em `--font-sans` e `--font-display`, e a mono em `--font-mono` e `--code-font-family`. O tamanho (`monoFontSize`) escala a raiz e o terminal. Os arquivos vêm de pacotes locais, sem CDN. Inter, Roboto, Open Sans, Outfit e Montserrat entram em 400, 500 e 600. Ubuntu entra em 400, 500 e 700, porque o pacote não publica 600. JetBrains Mono e Fira Code, quando usadas na interface, também têm 600. Segoe UI e SF Pro não são embutidas. IBM Plex Sans saiu do bundle. No seletor mono, Ubuntu Mono, Hack e Space Mono entram só no peso 400; as demais empacotadas, em 400 e 500. A Hack vem de `hack-font`, porque `@fontsource/hack` não está no registro. Cascadia Mono vale com ligaduras desligadas e Cascadia Code com ligadas. O interruptor (`monoLigatures`, padrão desligado) aplica `--code-ligatures` em `.font-mono`, `.xterm` e `.cm-editor`, e `@xterm/addon-ligatures` no terminal e no quadro de log. A grade de resultados SQL não segue esse seletor.

## Padrões de interação (obrigatórios)

> Regra do produto: **o que muda num lugar muda no sistema inteiro.** Ajuste visual vai no primitivo de `components/ui` ou num componente compartilhado, nunca só na tela onde o problema apareceu.

### Botões — escala única

Sempre `Button` de `components/ui/button.tsx`, escolhendo o `size`; **não** sobrescrever altura, padding ou fonte por `className`.

| `size` | Medida | Onde usar |
| --- | --- | --- |
| `default` | 36 px, `px-4`, 13 px | Ações de página e de modal (Salvar, Conectar, Criar) |
| `sm` | 32 px, `px-3`, 12 px | Barras de ferramentas, cartões, ações de seção |
| `xs` | 28 px, `px-2.5`, 12 px | Linhas densas: tabelas, listas, barras de abas |
| `icon` / `icon-sm` / `icon-xs` | 36 / 32 / 28 px quadrados | Botões só com ícone (sempre com `aria-label`) |

- Ação principal: `variant="default"` (azul), uma por área. Secundária: `outline`. Terciária: `ghost`. Destrutiva: `destructive`.
- Num par de botões (cabeçalho, rodapé de modal) os dois usam o mesmo `size`.
- Ações de um formulário ficam no **rodapé à direita**.

### Hover, cursor e foco

- Todo elemento clicável mostra **cursor de mão** (regra global em `assets/index.css`: `button`, `a[href]`, `select`, `role=button|menuitem|option|tab|switch`). Desabilitado mostra `not-allowed`.
- Todo elemento clicável tem **hover visível**: fundo `surface-elevated` (ou `border` sobre fundos já elevados) ou texto `muted → foreground`.
- Itens de menu (dropdown, contexto, select) destacam com `surface-elevated` — nunca a mesma cor do fundo do menu.
- Foco por teclado: `focus-visible:ring-2 ring-ring`.

### Formulários e telas de configuração — `FormCard`

`components/FormCard.tsx` é o bloco padrão de qualquer tela de edição: título, descrição curta, campos e rodapé com as ações à direita. Tom `danger` para exclusão (zona de perigo no fim da tela).

- Telas de detalhe: cartões de informação numa **grade com altura igual por linha** (`grid`), e seções de ferramenta (workflows, monitoramento, secrets, notas) empilhadas na largura toda. Proibido `columns-*` (mosaico).
- Status (ok, falha, pendente) sempre com `StatusPill` (`components/StatusPill.tsx`): verde sucesso, vermelho falha, âmbar atenção, neutro pendente. Falha se escreve "falha".
- Topo de página sempre com `PageHeader`; corpo com a mesma margem lateral (`px-8`).
- Painéis laterais de uma tela usam o mesmo cartão (`rounded-xl border bg-surface p-4`) que o conteúdo principal.
- Cartões **empilhados**, todos com a largura da área (`px-8 py-6`), sem limite fixo de largura e **nunca em mosaico** de duas colunas com alturas diferentes.
- O espaço horizontal é aproveitado **dentro** do cartão: campos em 2 ou mais colunas.
- Ações que ficam dentro de um formulário filho usam a mesma faixa de rodapé do `FormCard` (borda em cima, alinhadas à direita).
- Listas, logs e históricos ocupam a largura toda; texto corrido (manual) mantém largura de leitura.
- Campos curtos dividem a linha (gateway + porta, nome + cliente); campos longos ocupam a largura toda.
- Títulos de seção em caixa normal (`text-sm font-semibold`), não em CAIXA ALTA.

### Modais

Um só visual, definido em `components/ui/dialog.tsx` e `alert-dialog.tsx`: cantos `rounded-xl`, `p-6`, título 16 px semibold, descrição 14 px, fundo escurecido com leve desfoque, ações no rodapé à direita.

### Interruptores (`Switch`)

Trilha sempre visível (`border-strong` desligado, `accent` ligado). Ligado = azul com bolinha branca.

### Página de detalhe (servidor)

- Visão geral em **duas colunas que fluem**: à esquerda o conteúdo principal (Conexão, Workflows, Operação); à direita uma coluna fixa de ~22rem com Saúde, Recursos, Ligações e Acontecimentos. Cada coluna empilha seus cartões, sem vãos entre alturas diferentes.
- Listas de configuração (credenciais, túneis) usam **linhas alinhadas**: ícone, nome com dica, status (`StatusPill`), campo e ações com a mesma altura de `Button`.

### Listas longas em painéis

Listas que crescem (Mais usados, Atividade) têm altura máxima (`max-h-72`) e rolam por dentro. A rolagem fica num invólucro externo com folga para não cortar marcadores (bolinhas da linha do tempo).

## Componentes base

Primitivos em `components/ui` (shadcn/new-york): `button` (escala acima), `dialog`, `switch`, `dropdown-menu`, `scroll-area`, `tooltip`, `separator`, `badge`, `skeleton`, `collapsible`, `resizable`, `command` (cmdk).  
`FormCard` para formulários de configuração. `EmptyState` reutilizável para vazio/erro; `Skeleton` para carregamento.  
Command Palette em `features/command-palette` (busca fuzzy via fuse.js + índice `search:index`).

## Referências visuais

Ferramentas densas e calmas (TablePlus dark, Linear, Raycast) — não dashboards genéricos nem gradientes roxos.

### Preferências de aparência (0.1.61)

- **Cor de destaque:** `ui-store.accentColor` (6 opções em `ACCENT_COLORS`) sobrescreve `--color-accent` na raiz; o azul padrão mantém o valor do tema (o tema claro usa um azul mais escuro). Use sempre `accent`/`text-accent`, nunca a cor fixa.
- **Densidade:** `compact` reduz o tamanho da fonte raiz em 8%; tudo em `rem` acompanha. `<html data-density>` fica disponível para ajustes pontuais.
- **Faixa de produção:** `SessionIdentityBar` ganha fundo e borda vermelhos quando o ambiente é de produção e a preferência está ligada.
- **Segmentados:** filtros de período/tipo usam o mesmo `fieldset` com botões `aria-pressed` (Histórico, Ajustes → Densidade).
- **Itens do menu lateral:** `ui-store.hiddenNavItems` guarda as seções escondidas. Seção nova no menu entra em `OPTIONAL_NAV_ITEMS` e `OPTIONAL_ROUTES` e já aparece em Ajustes e no menu de contexto. Clientes e Ajustes são fixos.
