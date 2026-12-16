# Pipelines (CI/CD)

The **Pipelines** screen runs builds and deploys on your servers from a GitHub Actions–style YAML file. North itself is the runner: it opens SSH on the connections you already have, with the same credentials, VPN and host-key check as sessions.

## Create a pipeline

Click **New**. The editor starts with an example. On the right, **Validation** points at the error and its line, and **Where it runs** lists the servers the pipeline will touch. Only valid YAML can be saved.

```yaml
name: Deploy
on:
  manual: true
env:
  APP_DIR: /opt/app
jobs:
  build:
    runs-on: staging-server
    steps:
      - name: Update code
        run: cd $APP_DIR && git pull
  deploy:
    needs: build
    runs-on: [prod-01, prod-02]
    steps:
      - name: Restart
        run: sudo systemctl restart app
        env:
          TOKEN: ${{ secrets.DEPLOY_TOKEN }}
```

- **`runs-on`:** the name (or id) of an SSH connection. With a list, the job runs on each server at the same time.
- **`needs`:** the job waits for the others. Jobs without `needs` between them run in parallel.
- **`steps`:** each step runs on the server with `set -e`, so a failing command stops the step.
- **`env`:** on the pipeline, the job or the step. The innermost wins.
- **`if`:** `success()` (default), `failure()` (only if something failed before) or `always()`, e.g. for cleanup.
- **`timeout-minutes`** and **`continue-on-error: true`** work per step or per job.

## Secrets

Use `${{ secrets.NAME }}` in the YAML and set the value in the **Secrets** tab. Values stay in this computer's vault and never show in plain text: in logs they become `***`.

## Run and follow

Click **Run**. The **Runs** tab shows each job and server on the side, with each step, its status, duration and live log. **Cancel** stops everything. History keeps the last 50 runs of each pipeline.

## Automatic triggers

```yaml
on:
  schedule:
    - cron: "0 3 * * 1-5"   # 03:00, Monday to Friday (this computer's time)
  poll:
    runs-on: staging-server
    path: /opt/app
    branch: main
    interval-minutes: 5     # runs when a new commit lands on the branch
```

Turn on **Automatic triggers** in the Edit tab. Triggers are off by default.

**Important:** triggers only fire while North is open. With an active trigger or a running pipeline, closing the window keeps North in the tray. If you quit the app, North warns that pipelines will stop and asks first. Schedules missed while the app is closed do not run later.

When an automatic run finishes, or any run fails, North shows a system notification.
