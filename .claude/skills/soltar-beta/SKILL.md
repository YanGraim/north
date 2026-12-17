---
name: soltar-beta
description: >
  Solta uma versão beta (homologação) do North a partir de uma branch de feature: calcula
  X.Y.Z-beta.N, valida, cria e envia a tag vX.Y.Z-beta.N, acompanha o workflow de Release, que
  publica a build como pré-lançamento para quem está no canal Beta. Use quando o usuário pede para
  mandar uma feature para beta, homologação ou teste.
---

<!-- GERADO por scripts/harness/sync.mjs a partir de .agents/skills/soltar-beta/SKILL.md. Não edite: altere a fonte e rode `npm run harness:sync`. -->

# Soltar Beta

O push da tag `vX.Y.Z-beta.N` dispara `.github/workflows/release.yml`. Para tags com `-`, o build pega a versão da própria tag (não precisa de commit de versão) e a release sai **publicada como pré-lançamento** (sem rascunho, sem QA manual): os computadores no canal **Beta** (Ajustes → Atualizações → Canal) baixam sozinhos. Quem está no Estável não vê betas.

## Passo 1 — Pré-condições

- `git status --short` limpo.
- `git branch --show-current`: em geral uma `feature/*` ou `fix/*`. Beta da `develop` também vale. Nunca de `main`.
- `git fetch --tags origin` e a branch enviada ao remoto (`git push -u origin <branch>`).
- `npm run lint && npm run typecheck && npm run test` verdes. Qualquer falha interrompe.

## Passo 2 — Versão

- Última versão estável: `git tag -l 'v*' --sort=-v:refname | grep -v -- - | head -1` (ex.: `v0.1.65`).
- A beta é da **próxima** versão: patch + 1 (ex.: `0.1.66`), salvo se o usuário pedir outra (minor).
- `N` = maior `vX.Y.Z-beta.*` já existente + 1, começando em 1: `git tag -l 'v0.1.66-beta.*'`.
- Confirmar com o usuário: `v0.1.66-beta.1` a partir de `<branch>` (`<commit curto>`).

## Passo 3 — Tag e push

Avisar o usuário antes. Enviar só essa tag:

```bash
git tag v0.1.66-beta.1
git push origin v0.1.66-beta.1
```

Nunca `git push --tags`. Nunca apagar, mover ou recriar uma tag enviada: corrigir numa beta nova (`-beta.2`).

## Passo 4 — Acompanhar

`gh run watch` no run da tag até ficar verde (`verify`, `build`, `release`). Se falhar, parar e avisar com o job e o erro. No fim, conferir que a release está como **Pre-release** e tem `beta-mac.yml`, `beta.yml`, `beta-linux.yml` e os instaladores.

## Observações

- Betas não levam what's new nem commit de release. O what's new entra na release estável (skill `preparar-release`), que também chega a quem está no Beta.
- Várias features em beta ao mesmo tempo: cada tag é um build da sua branch; a última beta publicada é a que o canal Beta recebe. Para testar duas juntas, gerar a beta da `develop` (ou de uma branch com as duas).

## Saída esperada

```
🧪 Beta 0.1.66-beta.1 publicada

- Branch: feature/teleport (a1b2c3d)
- Tag v0.1.66-beta.1 → Actions verde → pré-lançamento no GitHub
- Quem está no canal Beta recebe na próxima verificação
```
