## Pipelines (CI/CD)

- **Pipelines:** describe el deploy en YAML (jobs, dependencias, servidores) y ejecútalo dentro de North, con log en vivo, aprobación antes de producción y disparo programado o por commit nuevo
- **Tag de producción sugerida:** North sugiere la próxima tag y puedes editarla en la aprobación; cada ejecución muestra quién la ejecutó
- **Valor por defecto y excepción por cliente:** el `env` del YAML es el valor por defecto; una variable con la misma clave en el grupo del servidor lo reemplaza solo para ese cliente
- **Contraseña sudo y clave de Git:** `auth: [sudo, git]` en un step usa las credenciales ya guardadas en la conexión, sin escribir nada en el YAML
- **Versiones en los servidores:** la página del cliente muestra qué tag ejecuta cada servidor
- **En una organización:** pipelines y versiones también funcionan en North Server

## Workflows

- **Servidores con clave:** la conexión acepta una clave SSH de Git, y la tag de deploy funciona sin sudo
- **Variables del workflow:** rutas con valor por defecto que cada grupo puede cambiar

Consulta el capítulo [Pipelines](pipelines) en el manual.
