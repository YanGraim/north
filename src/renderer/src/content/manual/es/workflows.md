# Workflows

Los **workflows** son acciones repetibles ligadas a un **grupo**: deploy, restart, health-check y similares — sin scripts sueltos fuera de North.

## Dónde crear y editar

1. Selecciona una conexión (o el grupo) en el inventario.
2. Abre el **hub de workflows** del grupo (panel de la conexión o Command Palette → Gestionar workflows…).
3. Crea el workflow: nombre, inputs opcionales y pasos (por ejemplo `ssh.exec`).

Las variables del **grupo** (config en texto plano) valen para todos los workflows de ese grupo. Los inputs se piden en el momento del run.

## Cómo ejecutar

- Panel de la conexión → sección Workflows
- Botón **Conectar** (menú split) → elegir un workflow
- Command Palette → **Ejecutar workflow…** (conexión SSH seleccionada)

La ejecución abre una **pestaña de run** con timeline, progreso y log por paso. La barra bajo el encabezado muestra el **cliente** y el entorno (**HML** / **PROD** / **DEV** y el nombre). El log del paso sigue la salida; si subes el historial, el follow se pausa hasta volver al final. La duración en el encabezado y en cada paso se congela al terminar. Ante un fallo, según la política del paso, puedes **Retry**, **Continue** o **Cancelar**.

## Secretos

Contraseñas y claves viven en la **bolsa de secretos de la conexión**, nunca en la definition del workflow ni en las variables del grupo. North puede pedirlas y ofrecer guardarlas en el vault cuando el paso necesite autenticarse.

## Variables del workflow

En el editor, **Variables del workflow** guarda valores por defecto, como `API_DIR=/var/www/html/wms-api` y `API_CONTAINER=wms-api-php-wms-1`. Usa `{{API_DIR}}` en los comandos, en la ruta del seguimiento Git y en la ruta de los tags. Cuando un cliente es distinto (por ejemplo, la carpeta `wmsapi`), crea en su grupo una variable con la misma clave: reemplaza el valor por defecto solo allí. En una organización, los valores por defecto quedan en el workflow, en el servidor, para todos.

## Git con clave y sudo sin contraseña

En **Credenciales de los workflows**, en la conexión, puedes subir el archivo de la **Clave SSH de Git** (deploy key). Con ella, `git pull`/`fetch` usa SSH con esa clave en lugar de usuario y contraseña, también en remotes `https://` de GitHub, Bitbucket y GitLab. La clave queda en el cofre de este equipo y solo llega al servidor en un archivo temporal, borrado al terminar el paso.

Los servidores con acceso por clave suelen tener sudo sin contraseña. Deja **Contraseña sudo** vacía: North lo detecta y usa sudo sin pedir nada. Si la carpeta `.git` es de otro usuario, la lista de tags intenta sudo sin contraseña y, si no funciona, lee los tags directo del remote, sin escribir nada en el servidor.

## Inputs (parámetros pedidos antes de ejecutar)

Un workflow puede pedir valores en el momento del run — por ejemplo, qué **tag** desplegar. En el editor, sección **Inputs**, cada input tiene clave, etiqueta, tipo (texto, lista/dropdown, sí-no) y si es obligatorio; en el comando, referencia el valor como `{{clave}}`.

Para un input de tipo lista, las opciones pueden venir de dos orígenes:

- **Opciones fijas**: una lista escrita manualmente (`etiqueta=valor` por línea).
- **Tags de Git (en vivo)**: en vez de escribir las tags, North ejecuta `git fetch --tags` en la ruta del repositorio indicada (por la misma conexión SSH) y arma el dropdown con las tags reales del servidor en el momento de ejecutar — sin riesgo de escribir la tag equivocada. Si el remote es HTTPS y pide autenticación, North usa **Usuario Git** y **Contraseña Git** de la sección Secretos de la conexión (los mismos secretos que usan los pasos de deploy). Si el repositorio solo es legible/escribible como otro usuario (ej: una carpeta de deploy propiedad de `www-data`), North también usa la **Contraseña sudo** de la conexión, cuando está configurada, para ejecutar el fetch con `sudo`. Sin los secretos necesarios completos, el fetch falla y el mensaje pide configurar Secretos.

El botón **Deploy por tag (Git)**, junto a "Adicionar input", crea de una vez un input listo para ese caso más común (clave `tag`, obligatorio, origen = Tags de Git, ruta pre-rellenada desde el Rastreo Git si ya está configurado abajo).

## Rastreo Git (opcional)

Un workflow puede activar el **rastreo Git**: actívalo en el editor e indica la ruta de un repositorio en el servidor (ej.: `/var/www/html/wms-api`), y North captura el commit actual antes de ejecutar y otra vez después. Si el commit cambió, registra automáticamente qué commits entraron, cuántos archivos se modificaron y si la ejecución tuvo éxito o falló — sin cambiar en nada lo que hace el workflow.

Esto no requiere API de proveedor Git (GitHub/Bitbucket) ni PRs — North lee el estado directamente del repositorio en el servidor, usando los mismos comandos SSH que el workflow ya usa. Si la ruta no existe o no es un repositorio Git, el rastreo simplemente no registra nada; el workflow sigue funcionando con normalidad.

El historial de actualizaciones aparece en dos lugares:

- **Dashboard** → sección **Últimas actualizaciones**, al final — vista global, cruzando todos los clientes/entornos: cuántas actualizaciones hoy/esta semana, un gráfico por semana y la línea de tiempo completa.
- **Panel de la conexión** → sección **Actualizaciones**, justo debajo de Workflows — la misma vista, filtrada solo al entorno de esa conexión.

En ambos casos, el historial es por **entorno**: si dos conexiones distintas (ej.: backend y frontend) actualizan el mismo entorno vía workflows separados, todo aparece junto.

## Notas de la versión

Si el commit actualizado tiene una tag de Git (ej.: `v3.5.040`), aparece junto al commit en la actualización. Abre una actualización y haz clic en **Notas da versão**: North arma un borrador a partir de los commits. Los commits `feat` pasan a **Novo** (nuevo), `fix` a **Correção** (corrección) y el resto a **Melhoria** (mejora), agrupados por scope (`feat(inventario): …` va a la sección Inventario). Los códigos de ticket como `WMS-277` van junto al título de la sección. Los merges y los commits `chore`, `docs` y `test` quedan fuera. Ajusta producto, versión, fecha, build y los textos (usa `**así**` para negrita), y luego usa **Copiar imagem** para pegar en WhatsApp, Teams o un e-mail, o **Salvar PNG** para guardar la imagen.

## En una organización

En una organización, los workflows y las variables del grupo quedan en el North Server y valen para todo el equipo. Quien tiene acceso al grupo (o al ambiente o cliente de arriba) ve y ejecuta sus workflows; solo Editor y Admin los crean y cambian. Quien recibió una sola conexión no ve los workflows del grupo.

El workflow se ejecuta en tu equipo, con tu acceso: si el cliente usa VPN, se conecta sola antes del primer paso y se desconecta después, igual que el SSH. Lo mismo vale en Mi workspace. El historial de ejecuciones y las contraseñas de Git y sudo que guardes quedan solo en este equipo.

Con el rastreo Git activado, cada actualización va al servidor con el nombre de quien la ejecutó: **Últimas actualizaciones** muestra "por Fulano" junto al commit, para que todo el equipo sepa quién actualizó cada ambiente.
