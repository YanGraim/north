# Segurança

## Princípios

1. **Credenciais nunca no SQLite em claro** — apenas referências (`credentialRef`) ao vault local.
2. **Renderer sem Node** — `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`.
3. **Superfície IPC mínima** — só canais do contrato em `shared/ipc`; validar inputs no main.
4. **Segredos fora do plano de dados** — `MessagePort` transporta bytes de sessão; credenciais resolvem só no main.
5. **Links externos** — `setWindowOpenHandler` abre no browser do SO; negar navegação in-app.
6. **CSP no HTML** — restringir `script-src` / `default-src` a `'self'` (WASM de RDP com política explícita quando necessário).

## Vault de credenciais (Parte 4)

Backend único: **`safeStorage` do Electron** (criptografa com Keychain/DPAPI/libsecret via Chromium). `keytar` está deprecado e **não** será usado.

| Plataforma | Mecanismo efetivo via `safeStorage`      |
| ---------- | ---------------------------------------- |
| macOS      | Keychain (Chromium)                      |
| Windows    | DPAPI                                    |
| Linux      | Secret Service / backend do Chromium     |

Fluxo:

1. Usuário salva senha/chave → main grava blob cifrado com `safeStorage` → retorna `credentialRef`
2. Ao abrir sessão → main resolve `credentialRef` → entrega ao driver **sem** expor o segredo ao renderer
3. UI recebe só estado da sessão e metadados (host, usuário mascarado, etc.)
4. **Reveal pontual (Access / Connection):** `vault:reveal-secret` devolve plaintext ao renderer **somente** se o `credentialRef` for owned por um `Access` ou `Connection`. UI mascara, revela temporariamente (~15s) e copia sob demanda. Senha nunca entra no `search:index` nem no export padrão.

Canais IPC do vault: `set-secret`, `delete-secret`, `has-secret`, `is-available`, `reveal-secret`.

Ver [ADR 0012](./adr/0012-accesses-tema-i18n.md).

## Sessões remotas

### SSH — host key checking

- Manter known_hosts local (arquivo ou tabela dedicada no `userData`).
- Na primeira conexão: prompt de confiança (fingerprint) antes de gravar.
- Em mismatch: bloquear e exigir confirmação explícita (não sobrescrever em silêncio).
- Preferir verificação estrita; “aceitar sempre” só com opt-in consciente.

### RDP / VNC — TLS e certificados

- Ponte TCP/TLS no main; o renderer/WASM não abre sockets crus ao host.
- Validar cadeia de certificados quando o protocolo usar TLS; permitir exceção explícita do usuário (pin / trust store local via mesmo fluxo do host-key SSH, `keyType: 'tls'`), nunca trust-all por padrão.
- Não logar material de autenticação NLA/credenciais no plano de controle.

### Exceção documentada — credenciais em sessão desktop

Clientes WASM (noVNC / IronRDP) precisam da senha no renderer para o handshake do protocolo gráfico. Regra:

1. O main resolve o segredo via vault e envia **uma única vez** no MessagePort da sessão (`type: 'desktop-auth'`).
2. O payload **não** passa por `window.north` nem por canais `invoke` de inventário/vault.
3. O renderer consome e descarta; não persiste em store/disco.
4. Ver [ADR 0009](./adr/0009-desktop-remoto-wasm.md).

### Pasta corrente do terminal SSH

O painel **Arquivos** ([REC-010](./recursos/rec-010-arquivos-do-diretorio-atual/especificacao.md), [ADR 0020](./adr/0020-listagem-cwd-terminal-ssh.md)) lê a pasta por OSC 7 do PTY. O texto do gancho é fixo no main e só entra em bash ou zsh; o renderer não o escolhe e ele não é gravado no servidor. O eco é descartado só quando os bytes são exatamente esse trecho. O path do OSC volta a ser validado no main antes do `readdir`. A listagem não interpola esse path num shell e não devolve a mensagem crua do ssh2.

A navegação desse painel ([REC-017](./recursos/rec-017-acoes-sftp-painel-terminal/especificacao.md), [ADR 0021](./adr/0021-cd-painel-pasta-terminal.md)) escreve um único `cd --` com `shellQuote`, montado no main a partir de um absoluto que `isSafePosixAbsolute` aceita. O renderer envia o path, não a linha. Se a linha de entrada ou um comando em primeiro plano estiver ocupado, o `cd` fica numa fila de um até o próximo OSC 7. Criar, renomear, excluir, baixar e enviar usam SFTP curto no mesmo `Client` e não interpolam o path num shell. A mensagem do ssh2 não volta ao renderer. A pasta local do download sai de um diálogo do main.

### Diretórios favoritos

Os caminhos de [REC-016](./recursos/rec-016-diretorios-favoritos-painel-arquivos/especificacao.md) ficam no SQLite local, fora da linha de `connections`. O main só grava um absoluto POSIX que `normalizeStartupDirectory` e `isSafePosixAbsolute` aceitam. Não são segredo, não entram no export nem na sincronização, e o clique não interpola o caminho num shell.

### Edição de arquivo remoto

O editor externo ([REC-014](./recursos/rec-014-editar-arquivo-remoto/especificacao.md)) é um executável cadastrado em `userData/external-editors.json`, fora do SQLite e do import/export. O main faz `spawn` com `shell: false` e um único argumento, o arquivo temporário. O caminho remoto não entra na lista. O corpo do arquivo não vai para o log. Fechar a sessão apaga o temporário e não mantém a conexão aberta por causa do editor.

### Isolamento

- Um `MessagePort` por sessão; fechar a porta ao encerrar a sessão.
- Drivers rodam no main; falha de um protocolo não deve derrubar o processo de UI.

## Hardening Electron

- Desabilitar `nodeIntegration` e manter `sandbox`
- Não expor `ipcRenderer` cru; só a API `window.north`
- Tratar todo payload IPC como não confiável
- Atualizações assinadas (quando houver auto-update)
- Princípio do menor privilégio em entitlements macOS

## Dados locais

- DB SQLite no `userData` do app
- Blobs do vault no `userData`, cifrados por `safeStorage`
- A lista de editores externos fica em `external-editors.json` no `userData`, sem segredo e fora do export
- Backup/export (Parte 10) deve permitir excluir segredos ou exportar só metadados

## Túneis SSH locais (ADR 0023)

- Túneis escutam só em `127.0.0.1`; o endereço não é configurável.
- Só encaminhamento local (`-L`); sem `-R` nem SOCKS.
- Mesma credencial do cofre, mesma verificação de chave do host e mesma VPN das sessões; tudo fecha ao sair do North.

## Pipelines de CI/CD (ADR 0024)

- **Execução remota automática:** um pipeline roda comandos via SSH nas conexões do `runs-on`. Há os mesmos controles das sessões: credencial do cofre resolvida no main, VPN reservada por execução (`prepareFollowVpn`) e chave do host conferida pelo diálogo e pelo `known_hosts` (`confirmHostKey`).
- **Gatilhos desligados por padrão:** agendamento (`on.schedule`) e polling (`on.poll`) só disparam com o switch ligado e o app aberto. Antes de salvar, a tela mostra as conexões que o pipeline toca.
- **Secrets:** são guardados no cofre (`safeStorage`), e a tabela `pipelines` só tem os `credentialRef`. Os valores são resolvidos no main no início da execução, mascarados (`***`) no log antes do IPC e da gravação no SQLite (por linha inteira, para não vazar valor dividido entre chunks) e nunca voltam ao renderer.
- **Logs:** limitados a 1 MiB por passo e às 50 últimas execuções por pipeline.
- **Organização (North Server):** os secrets do pipeline ficam selados no servidor (envelope com a chave mestra, AAD `pipeline:<id>:<nome>`) e só saem por `POST /pipelines/:id/secrets/resolve`, chamado pelo main no início de uma execução; cada leitura é auditada (`pipeline.secret.read`) e a listagem nunca traz valores. Só admins editam pipelines e secrets; qualquer membro roda. Um Visualizador que roda um pipeline recebe os secrets dele no main (nunca no renderer), o que é o mesmo nível de confiança de quem pode rodar o deploy: dê esse acesso só a quem pode fazer deploy. Só quem iniciou uma execução grava o progresso dela.
- **`auth` nos steps:** `auth: [sudo, git]` usa as credenciais da conexão (as mesmas dos workflows, no cofre deste computador), resolvidas no main na hora do step e embrulhadas como nos workflows (askpass, chave em arquivo temporário 600 apagado no fim, `sudo -S` pelo stdin). Os valores usados entram na máscara do log. Sudo sem senha só é usado quando `sudo -n true` passa.
- **SSH via Teleport (ADR 0025):** usa o `tsh` instalado, com `TELEPORT_HOME` próprio por bastion em `userData/teleport/`. O certificado do usuário e a chave ficam lá (gerados pelo `tsh`, nunca no SQLite, no North Server ou no renderer). Só a URL de callback local do `tsh login` é aberta no navegador, e ela não vai para log. Sem conector informado, o North lê `/web/config.js` do bastion sem credenciais, só para achar o conector SSO; o nome é validado e vai ao `tsh` como argumento, sem shell. A chave de host do nó precisa ser assinada pela CA `@cert-authority` do cluster; outra CA é recusada. A `ssh2` recebe um patch (`scripts/patch-ssh2.mjs`) para certificados OpenSSH.
- **Versões nos servidores:** a leitura usa só comandos git de consulta, numa sessão `exec` com as mesmas checagens de VPN e chave do host. Na organização, ler e gravar a leitura exige ver a conexão; acompanhar ou remover uma pasta exige editar a conexão.
- **Fechar o app:** com gatilho ativo ou execução em andamento, fechar a janela mantém o app na bandeja, e sair dele pede confirmação. As execuções interrompidas viram `cancelled` na próxima abertura.

## Ligação com a West (ADR 0026)

- Named pipe no Windows e socket local em pasta só do usuário no macOS e no Linux, sem porta de rede. Abrir o canal não dá acesso: o usuário autoriza comparando um código nos dois apps.
- Conversas seladas com AES-256-GCM; a chave fica no vault e é apagada em **Desconectar**.
- A West só recebe ids e nomes de clientes, servidores SSH e workflows (e a cor do cliente). Nunca endereços, usuários, anotações ou credenciais.
- Ela pode pedir para abrir um SSH no North. Workflow só roda depois da confirmação na tela do North.
- Dados de organização seguem o acesso da pessoa e a West grava só os ids do vínculo.

## Instalação da West (ADR 0027)

- Só começa depois da confirmação na tela, que mostra versão, tamanho e origem.
- O endereço é fixo no main (`Kompass-Inc/west-releases`, HTTPS). O renderer não envia URL, versão nem caminho.
- O nome do arquivo precisa seguir o padrão do sistema, e o tamanho e o SHA-512 precisam bater com a lista publicada. Senão, nada é executado.
- O hash vem do mesmo lugar que o arquivo: protege contra download corrompido ou trocado no caminho, não contra a conta que publica. A West ainda não tem assinatura digital.
- Instala só para o usuário, sem pedir administrador e sem shell.
