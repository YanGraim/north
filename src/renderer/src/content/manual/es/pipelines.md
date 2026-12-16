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

## Secrets

Usa `${{ secrets.NOMBRE }}` en el YAML y define el valor en la pestaña **Secrets**. Los valores quedan en la bóveda de este equipo y nunca aparecen en claro: en los logs se convierten en `***`.

## Ejecutar y seguir

Haz clic en **Ejecutar**. La pestaña **Ejecuciones** muestra cada job y servidor al costado, con cada paso, su estado, duración y log en vivo. **Cancelar** detiene todo. El historial guarda las últimas 50 ejecuciones de cada pipeline.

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
