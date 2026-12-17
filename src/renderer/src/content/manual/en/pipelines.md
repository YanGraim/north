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

## Inputs, outputs and approval

```yaml
inputs:
  client:
    description: Client
    options: [client-a, client-b]
jobs:
  read:
    runs-on: ${{ inputs.client }}-homolog
    steps:
      - run: echo "sha=$(git -C /app rev-parse HEAD)" >> "$NORTH_OUTPUT"
  deploy:
    needs: read
    approval: "Deploy ${{ needs.read.outputs.sha }} to ${{ inputs.client }}?"
    runs-on: ${{ inputs.client }}-prod
    steps:
      - run: git -C /app checkout ${{ needs.read.outputs.sha }}
```

- **`inputs`:** when you click **Run**, North asks for the values. With `options` it becomes a choice list. Use `${{ inputs.X }}` anywhere, `runs-on` included.
- **Outputs:** a step writes `name=value` to the `$NORTH_OUTPUT` file, and later jobs read `${{ needs.<job>.outputs.name }}`. The job must be in `needs`.
- **Editable field at approval:** with `approval: { message, edit: { name, label, value, pattern } }`, the approver can change the suggested value (e.g. the production tag). The approved value becomes `${{ approval.<name> }}` in the job and `needs.<job>.outputs.<name>` in later jobs.
- **Who ran it:** each run shows who clicked Run or, when a new commit triggered it, the commit author.
- **`approval`:** the pipeline stops before the job and shows the message, with Approve and Reject, plus a notification. Rejecting cancels the run.

## Templates

Under **New**, pick a starting point:

- **Branch deploy with tag:** updates the API and front on a branch (`develop` on the dev server, `release` on homologation servers), runs migrations and creates the same tag in both repos, like `release-4-12-007`. With `on.poll` it runs by itself when a new commit lands.
- **Production from homologation:** you choose the client. North reads the `release-*` tag running on that client's homologation, asks for approval showing the release and both hashes, suggests `prod-<client>-4-12-007` (or the next free number if 007 is already used in production), lets you edit the tag without reusing an existing one, creates it on the same commits, takes a validated database backup and only then checks out the tag in production, API first and then the front.

Adjust paths, containers and connection names in `env` and `runs-on`. The `env` values are the defaults: when a client is different (for example, the API in `/var/www/html/wmsapi`), create a variable with the same key (`API_DIR`) in its server's group. It replaces the default only in jobs that run on that server. Creating tags from the server needs push access to the repository (SSH agent forwarding, as in workflows, covers it).

## Sudo password and Git key

In a step, `auth` uses the credentials already saved on the `runs-on` connection, the same as workflows:

```yaml
- name: Migrations
  run: docker exec wms-api-php-wms-1 php artisan migrate --force
  auth: sudo        # the connection's sudo password, or passwordless sudo on key-based servers
- name: Update code
  run: git fetch --tags && git checkout "$TAG"
  auth: git         # the Git SSH key, or Git user and password
```

None of it is written in the YAML or shown in the log. With `auth: sudo`, the whole step runs as root: keep git in a separate step, or the `.git` folder becomes root's. If the server already has passwordless sudo, writing `sudo docker ...` in the command also works.

## Secrets

Use `${{ secrets.NAME }}` in the YAML and set the value in the **Secrets** tab. Values stay in this computer's vault and never show in plain text: in logs they become `***`.

## Run and follow

Click **Run**. The **Runs** tab shows each job and server on the side, with each step, its status, duration and live log. **Cancel** stops everything. History keeps the last 50 runs of each pipeline.

## In an organization (North Server)

In an organization workspace, pipelines, secrets and run history live on the server, visible to the team. A run executes on the North of whoever clicked Run, through that person's VPN and connections. Each run shows who ran it: your account or, when a commit triggered it, the commit author and who executed it. Only admins edit pipelines and secrets. When several teammates have North open, only one of them fires each schedule or new commit.

## Versions on servers

On the client page, the **Versions on servers** panel shows which tag each server runs. Click **+ folder**, pick the server, give it a name (API, Front) and enter the git folder, such as `/var/www/html/wms-api`. North reads the tag (or branch) and commit:

- whenever you open SSH on that server, through the VPN that is already up;
- after a pipeline deploys to it;
- on the refresh button, which brings the VPN up if needed.

The panel keeps the last reading with when and who read it, so you can check the version without connecting. In an organization, the whole team sees the same information.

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
