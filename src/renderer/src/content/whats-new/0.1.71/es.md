## SSH por Teleport

- **Teleport:** las conexiones SSH ganan la autenticación **Teleport**. Indica el bastión, el nombre del servidor y el login; North usa el `tsh` instalado, abre el inicio de sesión en el navegador y la terminal, los archivos, los logs, los túneles, los workflows y los pipelines pasan por el bastión.
- **Inicio de sesión SSO:** North descubre solo qué inicio de sesión usar (Microsoft, por ejemplo). Si el bastión tiene más de uno, indica el nombre en **Conector de inicio de sesión (SSO)** en la conexión.

Consulta el capítulo [Conectar](connect) en el manual.
