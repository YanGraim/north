# Pipelines (CI/CD)

A tela **Pipelines** roda build e deploy nos seus servidores com um arquivo YAML no estilo do GitHub Actions. O próprio North é o runner: ele abre SSH nas conexões que você já cadastrou, usando as mesmas credenciais, a mesma VPN e a mesma verificação de chave do host das sessões.

## Criar um pipeline

Clique em **Novo**. O editor já vem com um exemplo. Do lado direito, a **Validação** aponta o erro e a linha, e **Onde vai rodar** lista os servidores que o pipeline vai tocar. Só dá para salvar um YAML válido.

```yaml
name: Deploy
on:
  manual: true
env:
  APP_DIR: /opt/app
jobs:
  build:
    runs-on: servidor-homolog
    steps:
      - name: Atualizar código
        run: cd $APP_DIR && git pull
  deploy:
    needs: build
    runs-on: [prod-01, prod-02]
    steps:
      - name: Reiniciar
        run: sudo systemctl restart app
        env:
          TOKEN: ${{ secrets.DEPLOY_TOKEN }}
```

- **`runs-on`:** o nome (ou o id) de uma conexão SSH. Com uma lista, o job roda em cada servidor ao mesmo tempo.
- **`needs`:** o job espera os outros terminarem. Jobs sem `needs` entre si rodam em paralelo.
- **`steps`:** cada passo roda no servidor com `set -e`, então um comando que falha para o passo.
- **`env`:** no pipeline, no job ou no passo. O mais interno vence.
- **`if`:** `success()` (padrão), `failure()` (só se algo falhou antes) ou `always()`, por exemplo para limpeza.
- **`timeout-minutes`** e **`continue-on-error: true`** valem por passo ou por job.

## Parâmetros, saídas e aprovação

```yaml
inputs:
  client:
    description: Cliente
    options: [cliente-a, cliente-b]
jobs:
  read:
    runs-on: ${{ inputs.client }}-homolog
    steps:
      - run: echo "sha=$(git -C /app rev-parse HEAD)" >> "$NORTH_OUTPUT"
  deploy:
    needs: read
    approval: "Subir ${{ needs.read.outputs.sha }} em ${{ inputs.client }}?"
    runs-on: ${{ inputs.client }}-prod
    steps:
      - run: git -C /app checkout ${{ needs.read.outputs.sha }}
```

- **`inputs`:** ao clicar em **Rodar**, o North pede os valores. Com `options`, vira uma lista de escolha. Use `${{ inputs.X }}` em qualquer lugar, inclusive no `runs-on`.
- **Saídas:** um passo grava `nome=valor` no arquivo `$NORTH_OUTPUT`, e os jobs seguintes leem `${{ needs.<job>.outputs.nome }}`. O job precisa estar no `needs`.
- **Campo editável na aprovação:** com `approval: { message, edit: { name, label, value, pattern } }`, quem aprova pode trocar o valor sugerido (por exemplo, a tag de produção). O valor aprovado vira `${{ approval.<name> }}` no job e `needs.<job>.outputs.<name>` nos seguintes.
- **Quem rodou:** cada execução mostra quem clicou em Rodar ou, quando ela veio de um commit novo, o autor do commit.
- **`approval`:** o pipeline para antes do job e mostra a mensagem, com Aprovar e Rejeitar, além de uma notificação. Rejeitar cancela a execução.

## Templates

Em **Novo**, escolha um ponto de partida:

- **Deploy de branch com tag:** atualiza a API e o front numa branch (`develop` no servidor de dev, `release` nas homologações), roda as migrations e cria a mesma tag nos dois repositórios, como `release-4-12-007`. Com `on.poll`, roda sozinho quando entra commit novo.
- **Produção a partir da homologação:** você escolhe o cliente. O North lê a tag `release-*` que está rodando na homologação dele, pede aprovação mostrando a release e os dois hashes, sugere `prod-<cliente>-4-12-007` (ou o próximo número livre, se o 007 já existir em produção), deixa você editar a tag sem repetir uma existente, cria a tag nos mesmos commits, faz backup validado do banco e só então faz o checkout da tag na produção, primeiro a API e depois o front.

Ajuste os caminhos, os containers e os nomes das conexões no `env` e no `runs-on`. Os valores do `env` são o padrão: se um cliente for diferente (por exemplo, a API em `/var/www/html/wmsapi`), crie no grupo do servidor dele uma variável com a mesma chave (`API_DIR`). Ela troca o padrão só nos jobs que rodam nesse servidor. Criar tags pelo servidor exige que ele tenha permissão de push no repositório (o encaminhamento do agente SSH, como nos workflows, já resolve).

## Senha sudo e chave do Git

Num step, `auth` usa as credenciais já cadastradas na conexão do `runs-on`, as mesmas dos workflows:

```yaml
- name: Migrations
  run: docker exec wms-api-php-wms-1 php artisan migrate --force
  auth: sudo        # Senha sudo da conexão, ou sudo sem senha nos servidores por chave
- name: Atualizar código
  run: git fetch --tags && git checkout "$TAG"
  auth: git         # Chave SSH do Git, ou usuário e senha do Git
```

Nada disso fica escrito no YAML nem aparece no log. Com `auth: sudo`, o step inteiro roda como root: deixe o git num step separado, senão a pasta `.git` passa a ser do root. Se o servidor já faz sudo sem senha, escrever `sudo docker ...` no comando também funciona.

## Secrets

Use `${{ secrets.NOME }}` no YAML e cadastre o valor na aba **Secrets**. Os valores ficam no cofre deste computador e nunca aparecem em claro: nos logs, viram `***`.

## Rodar e acompanhar

Clique em **Rodar**. A aba **Execuções** mostra cada job e servidor na lateral, com cada passo, o status, a duração e o log ao vivo. **Cancelar** interrompe tudo. O histórico guarda as últimas 50 execuções de cada pipeline.

## Na organização (North Server)

Num workspace de organização, os pipelines, os secrets e o histórico ficam no servidor, visíveis para o time. A execução sai do North de quem clicou em Rodar, pela VPN e pelas conexões dessa pessoa. Cada execução mostra quem rodou: a sua conta, ou, quando veio de um commit, o autor do commit e quem executou. Só admins editam pipelines e secrets. Se vários colegas estiverem com o North aberto, só um deles dispara cada agendamento ou commit novo.

## Versões nos servidores

Na página do cliente, o painel **Versões nos servidores** mostra qual tag cada servidor está rodando. Clique em **+ pasta**, escolha o servidor, dê um nome (API, Front) e informe a pasta git, como `/var/www/html/wms-api`. O North lê a tag (ou a branch) e o commit:

- sempre que você abre SSH nesse servidor, pela VPN que já estiver de pé;
- depois de um pipeline que fez deploy nele;
- no botão de atualizar, que sobe a VPN se precisar.

O painel guarda a última leitura com quando e quem leu, então dá para conferir a versão sem conectar. Na organização, o time inteiro vê a mesma informação.

## Gatilhos automáticos

```yaml
on:
  schedule:
    - cron: "0 3 * * 1-5"   # 03:00, de segunda a sexta (horário deste computador)
  poll:
    runs-on: servidor-homolog
    path: /opt/app
    branch: main
    interval-minutes: 5     # roda quando entra commit novo na branch
```

Ligue **Gatilhos automáticos** na aba Editar. Os gatilhos vêm desligados por padrão.

**Importante:** os gatilhos só disparam com o North aberto. Com um gatilho ativo ou um pipeline rodando, fechar a janela deixa o North na bandeja. Se você sair do app, o North avisa que os pipelines vão parar e pergunta antes. Agendamentos perdidos com o app fechado não rodam depois.

Ao terminar uma execução automática, ou qualquer uma que falhar, o North mostra uma notificação do sistema.
