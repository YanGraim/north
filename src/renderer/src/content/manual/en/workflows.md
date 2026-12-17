# Workflows

**Workflows** are repeatable actions owned by a **group**: deploy, restart, health-check and similar — without loose scripts outside North.

## Where to create and edit

1. Select a connection (or the group) in the inventory.
2. Open the group **workflow hub** (connection panel or Command Palette → Manage workflows…).
3. Create the workflow: name, optional inputs and steps (for example `ssh.exec`).

**Group** variables (plaintext config) apply to every workflow in that group. Inputs are prompted at run time.

## How to run

- Connection panel → Workflows section
- **Connect** button (split menu) → pick a workflow
- Command Palette → **Run workflow…** (SSH connection selected)

Execution opens a **run tab** with timeline, progress and per-step log. The bar under the header shows the **client** and the environment (**HML** / **PROD** / **DEV** and the name). The step log follows the output; scrolling up pauses follow until you return to the bottom. Duration in the header and on each step freezes when the run finishes. On failure, depending on the step policy, you can **Retry**, **Continue** or **Cancel**.

## Secrets

Passwords and keys live in the connection **secrets bag**, never in the workflow definition or group variables. North may prompt and offer to save to the vault when a step needs authentication.

## Workflow variables

In the editor, **Workflow variables** keeps default values, such as `API_DIR=/var/www/html/wms-api` and `API_CONTAINER=wms-api-php-wms-1`. Use `{{API_DIR}}` in commands, in the Git tracking path and in the tags path. When a client is different (for example, the `wmsapi` folder), create a variable with the same key in its group: it replaces the default only there. In an organization, the defaults live in the workflow, on the server, for everyone.

## Git by key and passwordless sudo

In the connection's **Workflow credentials**, you can upload the **Git SSH key** file (deploy key). With it, `git pull`/`fetch` uses SSH with that key instead of user and password, also on `https://` remotes of GitHub, Bitbucket and GitLab. The key stays in this computer's vault and reaches the server only in a temporary file, deleted when the step ends.

Key-based servers usually have passwordless sudo. Leave **Sudo password** empty: North detects it and uses sudo without asking. If the `.git` folder belongs to another user, the tag list tries passwordless sudo and, failing that, reads the tags straight from the remote without writing anything on the server.

## Inputs (parameters requested before running)

A workflow can ask for values at run time — for example, which **tag** to deploy. In the editor, under **Inputs**, each input has a key, label, type (text, list/dropdown, yes-no) and whether it's required; reference the value in the command as `{{key}}`.

For a dropdown-type input, the options can come from two sources:

- **Fixed options**: a manually typed list (`label=value` per line).
- **Git tags (live)**: instead of typing the tags, North runs `git fetch --tags` at the given repository path (over the same SSH connection) and builds the dropdown from the server's real tags at run time — no risk of typing the wrong tag. If the remote is HTTPS and asks for authentication, North uses **Git username** and **Git password** from the connection's Secrets section (the same secrets deploy steps use). If the repository is only readable/writable as another user (e.g. a deploy folder owned by `www-data`), North also uses the connection's **Sudo password**, when set, to run the fetch with `sudo`. Without the needed secrets filled in, the fetch fails and the error asks you to configure Secrets.

The **Deploy by tag (Git)** button, next to "Add input", creates a ready-made input for this common case in one click (key `tag`, required, source = Git tags, path pre-filled from Git tracking if already set below).

## Git tracking (optional)

A workflow can enable **Git tracking**: toggle it on in the editor and give it a repository path on the server (e.g. `/var/www/html/wms-api`), and North captures the current commit before running and again after. If the commit changed, it automatically records which commits came in, how many files changed, and whether the run succeeded or failed — without changing anything about what the workflow does.

This needs no Git provider API (GitHub/Bitbucket) or PRs — North reads the state directly from the repository on the server, via the same SSH commands the workflow already uses. If the path doesn't exist or isn't a Git repository, tracking simply records nothing; the workflow still runs normally.

The update history shows up in two places:

- **Dashboard** → **Recent updates** section, at the bottom — a global view across every client/environment: how many updates today/this week, a per-week chart, and the full timeline.
- **Connection panel** → **Updates** section, right below Workflows — the same view, filtered to that connection's environment.

In both, history is scoped per **environment**: if two different connections (e.g. backend and frontend) update the same environment via separate workflows, it all shows up together.

## Release notes

If the updated commit has a Git tag (e.g. `v3.5.040`), it shows next to the commit in the update. Open an update and click **Notas da versão** (release notes): North drafts them from the commits. `feat` commits become **Novo** (new), `fix` becomes **Correção** (fix) and the rest **Melhoria** (improvement), grouped by scope (`feat(inventory): …` goes to the Inventory section). Ticket codes such as `WMS-277` move next to the section title. Merges and `chore`, `docs` and `test` commits are left out. Adjust product, version, date, build and the texts (use `**this**` for bold), then use **Copiar imagem** to paste into WhatsApp, Teams or an email, or **Salvar PNG** to save the image.

## In an organization

In an organization, workflows and group variables live on the North Server and are shared with the whole team. Whoever has access to the group (or the environment or client above it) sees and runs its workflows; only Editors and Admins create and change them. Someone given a single connection does not see the group's workflows.

The workflow runs on your computer, with your access: if the client uses a VPN, it comes up by itself before the first step and goes down afterwards, just like SSH. The same holds in My workspace. The run history and the Git and sudo passwords you save stay on this computer only.

With Git tracking on, each update goes to the server with the name of who ran it: **Latest updates** shows "by Someone" next to the commit, so the whole team knows who updated each environment.
