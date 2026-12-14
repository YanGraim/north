# Contenedores

La pantalla **Contenedores** muestra los contenedores Docker de tu máquina sin abrir Docker Desktop. North usa el motor que ya tienes y no instala nada por su cuenta.

## Motores compatibles

- **macOS:** Colima (recomendado, ligero), OrbStack o Docker Desktop. North busca sus sockets en ese orden y respeta `DOCKER_HOST`.
- **Linux:** Docker nativo (`/var/run/docker.sock`) o rootless.
- **Windows:** Docker Desktop, o Docker dentro de WSL2 (North llama a `wsl -e docker`).

Sin motor, la pantalla explica cómo instalarlo en tu sistema y muestra el comando para copiar. Motor detenido, Colima detenido, WSL sin distribución o socket sin permiso tienen su propio aviso. Después de corregirlo, haz clic en **Comprobar de nuevo**.

## Lista

Los contenedores se agrupan por proyecto de Docker Compose; los que no pertenecen a un proyecto quedan en **Sueltos**. Cada fila muestra estado, imagen, puertos publicados, CPU y memoria (actualizados cada 3 segundos mientras la pantalla está abierta) y el límite de memoria.

## Acciones

En el menú **⋯** de cada contenedor: **Iniciar**, **Detener**, **Reiniciar**, **Logs**, **Límite de memoria…** y **Eliminar** (solo detenido; pide confirmación). Mientras una acción se ejecuta, el menú de ese contenedor queda bloqueado.

- **Logs:** abre al lado las últimas 500 líneas y las sigue en vivo. Desplazarse hacia arriba pausa el seguimiento. Cerrar el panel detiene la lectura.
- **Límite de memoria:** en MiB (de 6 MiB a 1 TiB). Se aplica al instante, sin recrear el contenedor.

## Limpieza

Los contenedores detenidos hace más de 7 días aparecen en **Detenidos hace más de 7 días**. **Eliminar todos** los borra; imágenes y volúmenes con nombre se mantienen.
