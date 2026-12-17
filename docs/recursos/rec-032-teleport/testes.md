# REC-032 — Testes

- **Última atualização:** 2026-12-17

## Automatizados

- `src/main/protocols/teleport/tsh.test.ts`: endereço do bastion, `tsh status`/`tsh ls`, limpeza de erros (sem URL de callback), caminhos do `tsh` por sistema, chaves PKCS#8 (EC, RSA, Ed25519) e CAs do `known_hosts`.
- `teleport-ssh.integration.test.ts`: contra um Teleport real (pulado sem as variáveis `NORTH_TELEPORT_IT_*`): certificado de usuário, CA do nó, exec e SFTP; nó com CA errada recusado. Passou com Teleport 18.11.10 no Docker.

## Manuais (beta)

1. Instalar o `tsh` e criar uma conexão SSH com Autenticação **Teleport**, bastion, nó e login.
2. Conectar: o navegador abre o login Microsoft; ao voltar, o terminal abre.
3. Abrir Arquivos (SFTP), seguir um log e rodar um workflow na mesma conexão.
4. Reconectar depois de 5 min: não pede login de novo.
5. Repetir no Windows e no Linux.
6. Numa organização: outra pessoa abre a mesma conexão e faz o próprio login.
