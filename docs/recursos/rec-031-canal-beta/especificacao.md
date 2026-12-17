# REC-031 — Canal Beta (homologação)

- **Status:** 🔄 Em desenvolvimento
- **Ideia de origem:** — (pedido direto, 2026-12-17)
- **Criado em:** 2026-12-17
- **Última atualização:** 2026-12-17
- **ADRs:** —

## Visão geral

Mandar uma feature para homologação sem lançar para todo mundo: uma tag `vX.Y.Z-beta.N` de uma branch gera os instaladores e publica um pré-lançamento no GitHub; só os computadores no canal **Beta** recebem.

## Requisitos funcionais

| ID | Requisito | Prioridade |
| --- | --- | --- |
| RF-01 | Ajustes → Atualizações → **Canal**: Estável ou Beta, por computador | Alta |
| RF-02 | Tag `vX.Y.Z-beta.N` (de feature, fix ou develop) gera os instaladores com essa versão, sem commit de versão | Alta |
| RF-03 | A beta sai publicada como pré-lançamento, sem rascunho; o Estável não a vê | Alta |
| RF-04 | No Beta, a release estável seguinte também chega; voltar ao Estável nunca faz downgrade | Alta |
| RF-05 | Ordem de versões com pré-lançamento (`0.1.65 < 0.1.66-beta.1 < 0.1.66`) | Alta |
| RF-06 | Skill `soltar-beta` para o fluxo | Média |

## Fora de escopo

- Janela de instalação e instalação automática (o North continua perguntando antes de reiniciar).
- Escolher o canal pela organização (North Server): o canal é do computador.
