## New interface

- **New History:** each row shows time, client, item, what happened and the result, with a **Today / 7 days / 30 days / All** filter
- **Settings with a sections menu:** the menu on the left jumps straight to Profile, Appearance, Terminal, Updates and the rest
- **Tidier screens:** connection and access details, VPN, Home, History and Settings use the full width with aligned cards; ok and failure look the same everywhere; the VPN menu in the title bar shows how many are connected and each address
- **Clients panel:** workspace at the top, search everything, **Shortcuts** with **⌘1** to **⌘9**, **In use now** with the clients that have open sessions, and the connected VPN at the bottom
- **Client page:** environment tabs, **Continue** with the latest items, a table split into servers, databases, APIs and access, and on the side what needs attention, notes and activity
- **Full-page details:** servers and access open in place of the list; **Esc** goes back
- **Sessions as cards:** one, side by side, stacked or a grid of up to four, each with client, environment, folder, size and time connected
- **Type in all:** repeats what you type in the sessions on screen; blocked when one of them is production
- **New APIs section** in the side bar for collections; the local terminal now lives in the tab bar's **+**

- **Highlighted prompt in the terminal:** every line like `root@server:~#` gets a colored band, so you can find where each command starts amid long output

- **Containers redesigned:** list with a Running/Stopped filter and, beside it, memory and CPU charts, limit and logs for the chosen container
- **One-click VPN:** each VPN in the list shows its state and has Connect/Disconnect on its own row

- **Consistent interface:** buttons in fixed sizes, a hover highlight on every menu and clickable item, and settings screens (like the VPN one) in tidy cards

See the [Overview](overview) chapter in the manual.

## Containers

- **Containers screen:** see and control the Docker containers on your machine (Colima, OrbStack, Docker Desktop, native Docker or Docker in WSL) grouped by Compose project, with live CPU/memory, logs, memory limits and cleanup of containers stopped for more than 7 days

See the [Containers](containers) chapter in the manual.
