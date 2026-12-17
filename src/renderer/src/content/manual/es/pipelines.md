# Pipelines (CI/CD)

La pantalla **Pipelines** ejecuta build y deploy en tus servidores con un archivo YAML al estilo de GitHub Actions. North mismo es el runner: abre SSH en las conexiones que ya tienes, con las mismas credenciales, VPN y verificación de clave del host que las sesiones.

## Crear un pipeline

Haz clic en **Nuevo**. El editor trae un ejemplo. A la derecha, **Validación** señala el error y la línea, y **Dónde se ejecuta** lista los servidores que tocará el pipeline. Solo se puede guardar un YAML válido.

```yaml
name: Deploy
on:
  manual: true
env:
  APP_DIR: /opt/app
jobs:
  build:
    runs-on: servidor-staging
    steps:
      - name: Actualizar código
        run: cd $APP_DIR && git pull
  deploy:
    needs: build
    runs-on: [prod-01, prod-02]
    steps:
      - name: Reiniciar
        run: sudo systemctl restart app
        env:
          TOKEN: ${{ secrets.DEPLOY_TOKEN }}
```

- **`runs-on`:** el nombre (o id) de una conexión SSH. Con una lista, el job se ejecuta en cada servidor al mismo tiempo.
- **`needs`:** el job espera a que terminen los otros. Los jobs sin `needs` entre sí se ejecutan en paralelo.
- **`steps`:** cada paso se ejecuta en el servidor con `set -e`, así que un comando que falla detiene el paso.
- **`env`:** en el pipeline, el job o el paso. El más interno gana.
- **`if`:** `success()` (por defecto), `failure()` (solo si algo falló antes) o `always()`, por ejemplo para limpieza.
- **`timeout-minutes`** y **`continue-on-error: true`** valen por paso o por job.

## Parámetros, salidas y aprobación

```yaml
inputs:
  client:
    description: Cliente
    options: [cliente-a, cliente-b]
jobs:
  read:
    runs-on: ${{ inputs.client }}-homolog
    steps:
      - run: echo "sha=$(git -C /app rev-parse HEAD)" >> "$NORTH_OUTPUT"
  deploy:
    needs: read
    approval: "¿Desplegar ${{ needs.read.outputs.sha }} en ${{ inputs.client }}?"
    runs-on: ${{ inputs.client }}-prod
    steps:
      - run: git -C /app checkout ${{ needs.read.outputs.sha }}
```

- **`inputs`:** al hacer clic en **Ejecutar**, North pide los valores. Con `options` se vuelve una lista de opciones. Usa `${{ inputs.X }}` en cualquier lugar, incluso en `runs-on`.
- **Salidas:** un paso escribe `nombre=valor` en el archivo `$NORTH_OUTPUT`, y los jobs siguientes leen `${{ needs.<job>.outputs.nombre }}`. El job debe estar en `needs`.
- **Campo editable en la aprobación:** con `approval: { message, edit: { name, label, value, pattern } }`, quien aprueba puede cambiar el valor sugerido (por ejemplo, el tag de producción). El valor aprobado queda como `${{ approval.<name> }}` en el job y `needs.<job>.outputs.<name>` en los siguientes.
- **Quién lo ejecutó:** cada ejecución muestra quién hizo clic en Ejecutar o, cuando la disparó un commit nuevo, el autor del commit.
- **`approval`:** el pipeline se detiene antes del job y muestra el mensaje, con Aprobar y Rechazar, además de una notificación. Rechazar cancela la ejecución.

## Plantillas

En **Nuevo**, elige un punto de partida:

- **Deploy de rama con tag:** actualiza la API y el front en una rama (`develop` en el servidor de dev, `release` en las homologaciones), ejecuta las migraciones y crea el mismo tag en los dos repositorios, como `release-4-12-007`. Con `on.poll` se ejecuta solo cuando entra un commit nuevo.
- **Producción desde homologación:** eliges el cliente. North lee el tag `release-*` que corre en la homologación de ese cliente, pide aprobación mostrando la release y los dos hashes, sugiere `prod-<cliente>-4-12-007` (o el siguiente número libre si el 007 ya existe en producción), te deja editar el tag sin repetir uno existente, lo crea en los mismos commits, hace un backup validado de la base y solo entonces hace checkout del tag en producción, primero la API y luego el front.

Ajusta rutas, contenedores y nombres de conexiones en `env` y `runs-on`. Los valores de `env` son el valor por defecto: si un cliente es distinto (por ejemplo, la API en `/var/www/html/wmsapi`), crea en el grupo de su servidor una variable con la misma clave (`API_DIR`). Reemplaza el valor por defecto solo en los jobs que se ejecutan en ese servidor. Crear tags desde el servidor exige permiso de push en el repositorio (el reenvío del agente SSH, como en los workflows, lo resuelve).

## Contraseña sudo y clave de Git

En un step, `auth` usa las credenciales ya guardadas en la conexión del `runs-on`, las mismas de los workflows:

```yaml
- name: Migrations
  run: docker exec wms-api-php-wms-1 php artisan migrate --force
  auth: sudo        # contraseña sudo de la conexión, o sudo sin contraseña en servidores con clave
- name: Actualizar código
  run: git fetch --tags && git checkout "$TAG"
  auth: git         # clave SSH de Git, o usuario y contraseña de Git
```

Nada de eso queda escrito en el YAML ni aparece en el log. Con `auth: sudo`, todo el step se ejecuta como root: deja git en un step aparte, o la carpeta `.git` pasa a ser de root. Si el servidor ya tiene sudo sin contraseña, escribir `sudo docker ...` en el comando también funciona.

## Secrets

Usa `${{ secrets.NOMBRE }}` en el YAML y define el valor en la pestaña **Secrets**. Los valores quedan en la bóveda de este equipo y nunca aparecen en claro: en los logs se convierten en `***`.

## Ejecutar y seguir

Haz clic en **Ejecutar**. La pestaña **Ejecuciones** muestra cada job y servidor al costado, con cada paso, su estado, duración y log en vivo. **Cancelar** detiene todo. El historial guarda las últimas 50 ejecuciones de cada pipeline.

## En una organización (North Server)

En un workspace de organización, los pipelines, los secrets y el historial quedan en el servidor, visibles para el equipo. La ejecución sale del North de quien hizo clic en Ejecutar, por la VPN y las conexiones de esa persona. Cada ejecución muestra quién la ejecutó: tu cuenta o, cuando la disparó un commit, el autor del commit y quién la ejecutó. Solo los admins editan pipelines y secrets. Si varios compañeros tienen North abierto, solo uno dispara cada programación o commit nuevo.

## Versiones en los servidores

En la página del cliente, el panel **Versiones en los servidores** muestra qué tag ejecuta cada servidor. Haz clic en **+ carpeta**, elige el servidor, dale un nombre (API, Front) e indica la carpeta git, como `/var/www/html/wms-api`. North lee el tag (o la rama) y el commit:

- cada vez que abres SSH en ese servidor, por la VPN que ya esté activa;
- después de un pipeline que hizo deploy en él;
- en el botón de actualizar, que levanta la VPN si hace falta.

El panel guarda la última lectura con cuándo y quién la hizo, así puedes ver la versión sin conectarte. En una organización, todo el equipo ve la misma información.

## Disparadores automáticos

```yaml
on:
  schedule:
    - cron: "0 3 * * 1-5"   # 03:00, de lunes a viernes (hora de este equipo)
  poll:
    runs-on: servidor-staging
    path: /opt/app
    branch: main
    interval-minutes: 5     # se ejecuta cuando entra un commit nuevo en la rama
```

Activa **Disparadores automáticos** en la pestaña Editar. Vienen desactivados por defecto.

**Importante:** los disparadores solo funcionan con North abierto. Con un disparador activo o un pipeline en ejecución, cerrar la ventana deja North en la bandeja. Si sales de la app, North avisa que los pipelines se detendrán y pregunta antes. Las programaciones perdidas con la app cerrada no se ejecutan después.

Al terminar una ejecución automática, o cuando cualquiera falla, North muestra una notificación del sistema.
