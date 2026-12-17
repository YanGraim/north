# Organization

The inventory follows an explicit hierarchy:

1. **Client** — company or account you support
2. **Environment** — production, staging, lab, etc.
3. **Group** — logical grouping (region, stack, team)
4. **Items** — connections and accesses inside the group

In the **sidebar**, expand client → environment → group to see each connection and access as a leaf. Click opens the item in the center panel (deep link in the URL). Database icons use the engine brand when no custom icon is set.

## Connections vs accesses

| Type | Purpose |
| --- | --- |
| **Connection** | Remote server with a session (SSH, RDP, VNC, SFTP, FTP, Telnet, Serial) |
| **Access** | Database credential, portal login or other secret — **no** remote session |

Think of connections as “how I reach the host” and accesses as “what I use to authenticate to services”.

On client, environment, connection, access, and tag forms, you can type a hex color, open the system color picker, or reuse up to 10 custom colors saved on this computer.

## Workflows

The **group** owns workflows and project variables. A run targets a connection; credentials never live in the workflow — only in the connection secrets bag.

## Update the server

Admins see the North Server version in **Settings → You in <organization>** and, when a new release is out, the **Update** button. After you confirm, the server:

1. backs up the database;
2. downloads the new version (retrying if the network drops);
3. restarts the API (down for a few seconds) and checks that it came up.

If the new version does not come up, the server goes back to the previous one by itself, with the database as it was, and the reason shows in Settings. Members don't see this block, and every update goes to the audit log.

If you see "Automatic update is not installed", the server still needs the `north-updater` container: whoever runs the VPS installs it once (steps in `server/deploy/README.md`).
