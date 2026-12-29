# Conectar

Para abrir una sesión:

1. Selecciona una **conexión** en la lista.
2. Usa **Conectar** (o Enter en la Command Palette).
3. La sesión abre en una **pestaña** del workspace — terminal, escritorio, archivos o **estudio SQL**, según el tipo.

Las bases registradas como Access (PostgreSQL, MySQL/MariaDB, SQL Server, SQLite) también tienen **Conectar**. Detalles en el capítulo **Estudio SQL**.

## Workflows (SSH)

En el botón **Conectar**, el menú split también lista workflows del grupo. Puedes abrir la sesión interactiva o disparar un workflow sin salir del inventario. Detalles en el capítulo **Workflows**.

## Host key (SSH)

En la primera conexión SSH, North pide confirmar la clave del host. Acepta solo si el fingerprint coincide con lo esperado.

## Teleport (bastión)

Cuando el servidor solo acepta acceso por Teleport, elige **Autenticación → Teleport** en una conexión SSH:

- **Bastión de Teleport:** la dirección que abres en el navegador (p. ej. `bastion.empresa.com`).
- **Host:** el nombre del servidor tal como aparece en Teleport.
- **Usuario:** el login en el servidor (p. ej. `deploy`).
- **Conector de inicio de sesión (SSO):** opcional. En blanco, North descubre el conector en el bastión. Indica su nombre (p. ej. `entra`) si el bastión tiene más de uno o si aparece el aviso de inicio de sesión con contraseña.

North usa el **`tsh` instalado** en tu equipo ([goteleport.com/download](https://goteleport.com/download)). En la primera conexión, y cuando el certificado vence, el inicio de sesión se abre en el navegador; después terminal, archivos, logs, túneles, workflows y pipelines funcionan por el bastión. La clave del servidor se verifica con la autoridad del clúster, así que no aparece la confirmación de host key. En una organización, cada persona inicia su propia sesión.

## Agente SSH (git en el servidor)

Para ejecutar `git pull`/`git push` en un servidor con la clave de **tu** computadora (sin copiarla allí), activa **Reenviar agente SSH (ssh -A)** en la conexión. Funciona como `ssh -A` en una terminal y viene desactivado por defecto.

1. Carga la clave en tu agente local: `ssh-add ~/.ssh/id_ed25519`. En Windows, el servicio **OpenSSH Authentication Agent** debe estar habilitado.
2. Activa la opción en la conexión y conéctate.
3. En el servidor, prueba con `ssh -T git@tu-gitlab` (o el comando que indique tu GitLab).

Actívalo solo en servidores de confianza: quien tenga root en el servidor puede usar el agente mientras la sesión esté abierta. Si el agente no está en ejecución o el servidor bloquea el reenvío, la sesión se abre igual, solo que sin el agente, y North muestra un aviso amarillo en la terminal con el motivo. Por Teleport, el reenvío también depende de que tu certificado lo permita (`permit-agent-forwarding`).

## Terminal

En una pestaña de sesión terminal:

- La barra superior muestra `usuario@host`, la carpeta del **entorno** y el badge **HML** / **PROD** / **DEV** cuando el nombre tiene contexto — la pestaña también lleva la etiqueta corta, junto con el nombre del **cliente**, para distinguir pestañas del mismo entorno entre clientes diferentes.
- El terminal sigue la salida mientras estás al final; si subes el historial, no vuelve a saltar.
- Haz clic en la línea de comando actual para colocar el cursor (sin usar las flechas). Arrastrar sigue seleccionando texto.
- El botón del medio copia el texto seleccionado y quita la selección. Sin selección, pega el portapapeles, incluida una imagen, que se vuelve una ruta. El botón derecho sigue abriendo el menú.
- En **Configuración**, en la sección **Terminal**, **El botón derecho copia o pega** intercambia esos papeles. Nace apagado. Encendido, el derecho copia o pega y el medio abre el mismo menú. Fuera del terminal, los botones no cambian.
- **⌘A** (macOS) o **Ctrl+A** (Windows/Linux) selecciona el texto escrito en la línea (no el prompt); pulsa otra vez para seleccionar todo el historial. Con la selección activa, **Backspace** / **Delete** borra ese texto; **⌘X** / **Ctrl+X** corta (copia y borra). En Mac, **Ctrl+A** sigue yendo al shell (inicio de línea).
- El menú contextual (clic derecho) tiene **Pegar contraseña guardada** cuando la conexión tiene una contraseña o contraseña de sudo guardada — pega el secreto guardado en el vault directo en la terminal (útil para `sudo su` y similares), sin pasar nunca por el portapapeles del sistema.
- Pegar una imagen (⌘V/Ctrl+V con una imagen copiada, por ejemplo un screenshot) la guarda en un archivo temporal y pega la ruta como texto — igual que hacen iTerm2/Terminal.app. Útil para mandar una imagen a CLIs de agente (Claude Code y similares) corriendo en la terminal.
- Si la conexión SSH tiene **Directorio inicial**, el shell ya abre en esa carpeta (`/var/www` o `~/app`). Sin el campo, abre en el directorio de inicio de sesión, como antes. Si la carpeta no existe o no se puede entrar, la sesión sigue en el login y una línea amarilla `[North]` dice el motivo.
- En la terminal SSH de una conexión guardada, la badge **Archivos** queda al lado del entorno (o de la carpeta, cuando no hay entorno) y abre un panel a la derecha de la terminal con los archivos de la carpeta en la que está el shell. North lee esa carpeta por el prompt de bash y zsh de esta sesión; un `cd` actualiza la lista. Entrar en una carpeta, subir, ir a la carpeta de login o hacer clic en un tramo del camino escribe `cd` en el shell. La lista solo cambia cuando el prompt confirma la carpeta. Si la línea ya tiene texto, el `cd` espera. Descargar pide la carpeta de destino. Se puede enviar, abrir, crear, renombrar y eliminar, y también guardar el directorio inicial y seguir un log. Actualizar solo vuelve a leer la misma carpeta. Mientras la carpeta no llega, el panel avisa y no muestra el directorio de login en su lugar. Cerrar la badge oculta el panel. El shell local, Telnet, serial, el workspace de agente, el workflow, FTP, RDP y el explorador de archivos no tienen esta badge.
- En **Archivos de log**, cada ruta (`/var/log/app.log` o `~/app/app.log`) tiene un panel que sigue el archivo y continúa después de la rotación. **Seguir** abre el panel en la franja de abajo. **Destacar** lo lleva a una ventana que sigue visible con la ventana principal minimizada. Cerrar el panel o la app termina el seguimiento. Sin archivos, nada cambia.
- En el menú contextual de la terminal SSH, **Definir directorio predeterminado** guarda la carpeta seleccionada — o la carpeta del archivo, si la selección es un archivo — como **Directorio inicial** y entra en ella en esta sesión. Si ya hay otro directorio, North pide confirmación antes de cambiarlo. **Añadir archivo de log** incluye el archivo en la lista y abre el panel. Un directorio no entra en la lista. **Seguir log** sigue la ruta seleccionada en vivo sin guardar el archivo en la conexión. Si esa ruta ya está abierta, el panel existente pasa al frente; una ruta no válida solo avisa.

## Archivos (SFTP/FTP)

Las conexiones SFTP y FTP se abren en un explorador de archivos de dos paneles, al estilo de WinSCP: **tu computadora a la izquierda** y **el servidor a la derecha**. En una conexión SSH, haz clic derecho y elige **Abrir archivos (SFTP)** para ver los archivos del mismo servidor, con el mismo usuario y contraseña. Si esa conexión tiene **Directorio inicial**, el panel del servidor abre en esa carpeta; el botón de inicio sigue yendo al directorio de inicio de sesión. Si la carpeta no se puede abrir, el panel abre en el login y un aviso explica el motivo.

En el panel remoto de una conexión SSH guardada, el botón **Definir directorio predeterminado** está antes del campo de ruta. Guarda la carpeta que el panel está listando como **Directorio inicial**. Si la conexión ya tiene un directorio, North pide confirmación antes de cambiarlo; cancelar no graba nada.

En el panel remoto de SFTP y de FTP, **Directorios favoritos** guarda la carpeta que está abierta, solo en esta conexión. Un clic vuelve a esa carpeta. Quitar solo saca la ruta de la lista. Otra conexión no ve esas rutas, y no entran en la exportación. Si la carpeta ya no existe, North avisa y sigue en la carpeta actual. El panel local y el panel al lado del terminal no tienen esta lista.

En el menú contextual de un archivo de ese panel, **Añadir al monitoreo** incluye el archivo en la lista y abre el panel. **Monitorear en tiempo real** abre el panel sin guardar el archivo en la conexión. Una carpeta, un enlace, otro tipo o más de un elemento dejan los dos ítems no disponibles. El panel local y las conexiones FTP no tienen el botón ni estos ítems.

- Arrastra archivos o carpetas de un panel al otro para copiarlos. Las carpetas se copian con todo su contenido. También puedes arrastrar desde Finder/Explorador directo al panel del servidor.
- Atajos en el panel activo: **F5** copia la selección al otro lado, **F2** renombra, **F7** crea una carpeta, **Supr** elimina, **Enter** abre, **Retroceso** sube una carpeta. **⌘/Ctrl+clic** y **Shift+clic** seleccionan varios.
- Doble clic en un archivo local lo abre con la app predeterminada del sistema; en un archivo remoto, lo descarga a la carpeta abierta a la izquierda.
- En el menú del panel remoto, **Editar** abre un archivo de texto en el editor de North. **Guardar** (o Ctrl/Cmd+S) devuelve el archivo y sustituye el que está en el servidor. **Editar con…** abre un editor registrado en Configuración → Editores; cada guardado en ese programa también devuelve el archivo. Una carpeta, un archivo binario o un archivo demasiado grande avisa y no abre. Cerrar la pestaña o la sesión borra la copia temporal y detiene el envío. **Abrir** y el doble clic siguen solo descargando.
- Las columnas muestran tamaño, fecha, permisos (`rwxr-xr-x`) y dueño; haz clic en el encabezado para ordenar. La barra muestra cada carpeta de la ruta: haz clic en un tramo para abrir esa carpeta. El tramo final, o el área vacía de la barra, abre el campo para escribir; Enter confirma y Esc vuelve. En Windows, el selector de al lado cambia de unidad.
- La cola de abajo muestra cada transferencia con su progreso y un botón para cancelar. Cancelar detiene al instante el archivo en curso y borra la copia parcial.
- Si algún elemento ya existe en el destino, North pregunta antes: **Sobrescribir**, **Omitir existentes** o **Cancelar**. La elección vale también para los archivos dentro de las carpetas.
- Eliminar en el panel local envía a la papelera del sistema. El servidor no tiene papelera (SFTP/FTP no la tienen), así que la confirmación avisa que es permanente y que las carpetas se borran con todo su contenido.

## Terminal local

**Terminal local**, en el botón **Terminal** del menú fijo a la izquierda o por la Command Palette (**⌘/Ctrl+K**), abre el shell de tu propia máquina — sin host, sin credencial, sin Connection guardada. Corre en el proceso main, igual que las demás sesiones de terminal; cerrar la pestaña termina el proceso del shell.

## Monitoreo

En el panel de detalles de una Conexión, la sección **Monitoreo** activa una checkeo periódico de disponibilidad (¿el puerto TCP responde?) — no es una sesión de verdad, no autentica, solo verifica si el host está arriba, igual que North lo haría para abrir la sesión. Es opt-in, por conexión; apagado por defecto.

Cuando cambia de estado (subió o cayó), North graba un evento en el historial (visible en la propia sección y en el widget **Monitoreo** del Dashboard, con todas las conexiones monitoreadas) y manda una notificación nativa del sistema. No guarda cada checkeo, solo los cambios — así "3 caídas esta semana" se lee rápido sin volverse una base gigante.

Hoy solo Connections (SSH/RDP/VNC/FTP/SFTP/Telnet) se pueden monitorear — Access de base de datos queda afuera por estar normalmente detrás de una VPN/firewall más restrictivo, lo que generaría falsas alarmas seguido.

## Favoritos y pestañas

- Marca conexiones como favoritas para acceso rápido.
- Varias pestañas pueden quedar abiertas; cierra con el atajo de cerrar pestaña.
- Duplicar pestaña reabre la misma conexión en paralelo.


## Recursos y túneles

En un servidor SSH, la tarjeta **Recursos** lee disco, memoria y carga al hacer clic en **Leer ahora** (solo `df` y `/proc`, no se cambia nada).

La pestaña **Túneles** guarda reenvíos de puerto: elige un puerto local, el host y el puerto vistos por el servidor, y haz clic en **Abrir**. Usa `127.0.0.1:<puerto local>` en tu equipo. El túnel escucha solo en tu equipo y se cierra al salir de North.

En la terminal, el botón **Snippets** guarda comandos frecuentes; Shift+clic los ejecuta. No guardes contraseñas en snippets.

En la lista del cliente, los logins web tienen el botón **Abrir portal**: un clic conecta la VPN del cliente si hace falta y abre el portal en el navegador.
