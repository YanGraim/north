# ADR 0025 — SSH via Teleport com o `tsh` instalado

- **Status:** Proposto
- **Data:** 2026-12-17
- **Origem:** [REC-032](../recursos/rec-032-teleport/especificacao.md) (IDEIA-028)

## Contexto

Um cliente passou a exigir acesso SSH só por um bastion Teleport, com login Microsoft e MFA. O North abre SSH com a `ssh2` dentro do app; o Teleport autentica com certificados OpenSSH de curta duração emitidos pelo `tsh` e apresenta a chave de host dos nós também como certificado. A `ssh2` 1.17 não suporta nenhum dos dois.

## Decisões

1. **Teleport é um método de autenticação da conexão SSH** (`authMethod: 'teleport'`), não um protocolo novo. `host` é o nome do nó no Teleport, `username` o login nele e `teleportProxy` o endereço do bastion. Terminal, SFTP, logs, túneis, workflows e pipelines passam a funcionar pelo bastion porque todos usam `buildSshConnectConfig`.
2. **O North usa o `tsh` já instalado** (PATH e pastas usuais por sistema) e não o distribui nem baixa: a Teleport Community License restringe quem pode usá-lo. Sem `tsh`, a conexão falha com uma mensagem que aponta o download oficial.
3. **Transporte:** `tsh proxy ssh <login>@<nó>:0` é o socket da `ssh2` (como o `ProxyCommand` do OpenSSH). A sessão SSH continua fim a fim dentro do app.
4. **Login por pessoa, no computador dela:** cada bastion tem um `TELEPORT_HOME` próprio em `userData/teleport/<proxy>`, separado do `~/.tsh` do usuário. Sem certificado válido (ou a menos de 5 min de expirar), o North roda `tsh login --browser=none` e abre no navegador só a URL de callback local (`127.0.0.1`/`localhost`); a URL não vai para log nem para o renderer.
5. **Patch da `ssh2`** em `scripts/patch-ssh2.mjs`, aplicado no `postinstall`, idempotente e travado na 1.17.x: certificados de usuário na autenticação e de host na troca de chaves. Sem dependência nova (`patch-package`).
6. **Chave de host:** o certificado do nó precisa ser assinado por uma CA `@cert-authority` do `known_hosts` que o `tsh` grava para o cluster. Nó com outra CA é recusado. O prompt de host key do North não aparece, porque a confiança vem da CA.
7. **Organização (North Server):** a conexão (com `teleportProxy`) fica no servidor (migração 13); o login e o certificado nunca saem do computador de quem conecta, como a VPN (REC-025).
8. **Encaminhamento de agente** só quando a conexão pede e o certificado tem `permit-agent-forwarding`.
9. **Conector de login (BUG-009):** a conexão pode guardar o conector SSO (`teleportAuth`, migração local 30 e do servidor 14), passado em `tsh login --auth`. Em branco, o North lê `https://<bastion>/web/config.js` sem credenciais, só quando precisa de login. É um endpoint interno do Teleport: a resposta é tratada como dado (JSON, sem `eval`), e qualquer falha mantém o padrão do cluster.

## Alternativas consideradas

- **Abrir o `tsh ssh` num terminal local:** perde SFTP, logs, túneis, workflows e pipelines.
- **Implementar o protocolo do Teleport (gRPC/web) no North:** grande, frágil a versões do servidor e duplicaria o `tsh`.
- **Distribuir o `tsh` com o app:** barrado pela licença.

## Consequências

- Atualizar a `ssh2` exige revisar o patch (o script falha o install em outra versão).
- Depende do `tsh` do usuário estar instalado e compatível com o cluster.
- Publicado na `0.1.71` com a homologação em bastion real, no Windows e no Linux ainda pendente (REC-032).
