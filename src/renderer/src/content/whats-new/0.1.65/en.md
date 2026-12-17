## Pipelines (CI/CD)

- **Pipelines:** describe the deploy in YAML (jobs, dependencies, servers) and run it inside North, with a live log, approval before production and scheduled or new-commit triggers
- **Suggested production tag:** North suggests the next tag and you can edit it at approval; each run shows who ran it
- **Defaults and per-client exceptions:** the YAML `env` is the default; a variable with the same key in the server's group replaces it only for that client
- **Sudo password and Git key:** `auth: [sudo, git]` on a step uses the credentials already saved on the connection, with nothing written in the YAML
- **Versions on servers:** the client page shows which tag each server is running
- **In an organization:** pipelines and versions also work on North Server

## Workflows

- **Key-based servers:** the connection accepts a Git SSH key, and the deploy tag works without sudo
- **Workflow variables:** paths with a default value each group can change

See the [Pipelines](pipelines) chapter in the manual.
