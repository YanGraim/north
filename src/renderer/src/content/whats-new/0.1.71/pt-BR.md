## SSH via Teleport

- **Teleport:** conexões SSH ganham a autenticação **Teleport**. Informe o bastion, o nome do servidor e o login; o North usa o `tsh` instalado, abre o login no navegador e o terminal, os arquivos, os logs, os túneis, os workflows e os pipelines passam pelo bastion.
- **Login SSO:** o North descobre sozinho qual login usar (Microsoft, por exemplo). Se o bastion tiver mais de um, informe o nome em **Conector de login (SSO)** na conexão.

Veja o capítulo [Conectar](connect) no manual.
