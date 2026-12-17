# REC-031 — Testes

- **Última atualização:** 2026-12-17

| ID | Cenário | Como verificar |
| --- | --- | --- |
| CT-01 | Ordem de versões com `-beta.N` | `src/shared/lib/semver.test.ts` |
| CT-02 | Canal salvo por computador, padrão Estável | `src/main/update-channel.test.ts` |
| CT-03 | Tag `v0.1.66-beta.1` → Actions verde → pré-lançamento com `beta*.yml` | Manual (GitHub) |
| CT-04 | App 0.1.65 no Beta recebe a `0.1.66-beta.1`; no Estável, não | Manual |
| CT-05 | App na beta recebe a `0.1.66` estável quando publicada | Manual |
