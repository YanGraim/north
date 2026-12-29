## SSH through Teleport

- **Teleport:** SSH connections get the **Teleport** authentication. Enter the bastion, the server name and the login; North uses the installed `tsh`, opens sign-in in the browser, and the terminal, files, logs, tunnels, workflows and pipelines go through the bastion.
- **SSO sign-in:** North finds which sign-in to use (Microsoft, for example). If the bastion has more than one, enter its name in **Login connector (SSO)** on the connection.

See the [Connect](connect) chapter in the manual.
