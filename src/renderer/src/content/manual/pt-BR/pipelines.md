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

## Secrets

Use `${{ secrets.NOME }}` no YAML e cadastre o valor na aba **Secrets**. Os valores ficam no cofre deste computador e nunca aparecem em claro: nos logs, viram `***`.

## Rodar e acompanhar

Clique em **Rodar**. A aba **Execuções** mostra cada job e servidor na lateral, com cada passo, o status, a duração e o log ao vivo. **Cancelar** interrompe tudo. O histórico guarda as últimas 50 execuções de cada pipeline.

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
