# REC-032 — SSH via Teleport

- **Status:** 🧪 Em testes (beta `0.1.67-beta.1`)
- **Origem:** IDEIA-028
- **ADR:** [0025](../../adr/0025-ssh-via-teleport.md)
- **Última atualização:** 2026-12-17

## Objetivo

Conectar por SSH a servidores que só aceitam acesso pelo Teleport, sem sair do North: terminal, arquivos, logs, túneis, workflows e pipelines.

## Escopo

- Método de autenticação **Teleport** na conexão SSH, com o campo **Bastion do Teleport**; host = nó, usuário = login.
- `tsh` instalado detectado no macOS, Windows e Linux; North não o distribui.
- Login automático pelo navegador na primeira conexão ou quando o certificado expira.
- Chave de host validada pela CA do cluster.
- Paridade com o North Server (coluna `teleport_proxy`, migração 13).

## Fora do escopo (próximas betas)

- Listar nós e logins do cluster no formulário (`tsh ls` / `tsh status`).
- Tela de status do login e botão de sair.
