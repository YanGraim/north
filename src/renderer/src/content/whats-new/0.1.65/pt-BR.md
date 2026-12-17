## Pipelines (CI/CD)

- **Pipelines:** descreva o deploy em YAML (jobs, dependências, servidores) e rode de dentro do North, com log ao vivo, aprovação antes da produção e disparo agendado ou por commit novo
- **Tag de produção sugerida:** o North sugere a próxima tag e você pode editar na aprovação; cada execução mostra quem rodou
- **Padrão e exceção por cliente:** o `env` do YAML é o padrão; uma variável do grupo do servidor com a mesma chave troca o valor só para aquele cliente
- **Senha sudo e chave do Git:** `auth: [sudo, git]` num step usa as credenciais já cadastradas na conexão, sem escrever nada no YAML
- **Versões nos servidores:** a página do cliente mostra qual tag cada servidor está rodando
- **Na organização:** pipelines e versões funcionam também no North Server

## Workflows

- **Servidores por chave:** a conexão aceita uma chave SSH do Git, e a tag de deploy funciona sem sudo
- **Variáveis do workflow:** caminhos com valor padrão que cada grupo pode trocar

Veja o capítulo [Pipelines](pipelines) no manual.
