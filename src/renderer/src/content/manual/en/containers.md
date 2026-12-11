# Containers

The **Containers** screen shows your machine's Docker containers without opening Docker Desktop. North uses the engine you already have and installs nothing by itself.

## Supported engines

- **macOS:** Colima (recommended, light), OrbStack or Docker Desktop. North looks for their sockets in that order and honours `DOCKER_HOST`.
- **Linux:** native Docker (`/var/run/docker.sock`) or rootless.
- **Windows:** Docker Desktop, or Docker inside WSL2 (North calls `wsl -e docker`).

Without an engine, the screen explains how to install one on your system and shows the command to copy. A stopped engine, stopped Colima, WSL without a distribution or a socket without permission each get their own notice. After fixing it, click **Check again**.

## List

Containers are grouped by Docker Compose project; those outside a project go under **Stand-alone**. Each row shows state, image, published ports, CPU and memory (refreshed every 3 seconds while the screen is open) and the memory limit.

## Actions

In each container's **⋯** menu: **Start**, **Stop**, **Restart**, **Logs**, **Memory limit…** and **Remove** (only when stopped; asks for confirmation). While an action runs, that container's menu is locked.

- **Logs:** opens the last 500 lines on the side and follows them live. Scrolling up pauses following. Closing the panel stops reading.
- **Memory limit:** in MiB (6 MiB to 1 TiB). Applies right away, without recreating the container.

## Cleanup

Containers stopped for more than 7 days appear under **Stopped for more than 7 days**. **Remove all** deletes them; images and named volumes stay.
