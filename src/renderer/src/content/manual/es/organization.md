# Organización

El inventario sigue una jerarquía explícita:

1. **Cliente** — empresa o cuenta que atiendes
2. **Entorno** — producción, staging, lab, etc.
3. **Grupo** — agrupación lógica (región, stack, equipo)
4. **Ítems** — conexiones y accesos dentro del grupo

En la **sidebar**, expande cliente → entorno → grupo para ver cada conexión y acceso como hoja. El clic abre el ítem en el panel central (deep link en la URL). Los iconos de base de datos usan la marca del motor cuando no hay icono personalizado.

## Conexiones vs accesos

| Tipo | Para qué |
| --- | --- |
| **Conexión** | Servidor remoto con sesión (SSH, RDP, VNC, SFTP, FTP, Telnet, Serial) |
| **Acceso** | Credencial de base de datos, login de portal u otro secreto — **sin** sesión remota |

Piensa en conexiones como “cómo llego al host” y accesos como “qué uso para autenticarme en servicios”.

En el formulario de cliente, entorno, conexión, acceso y etiqueta, puedes escribir un hexadecimal, abrir el selector de color del sistema o reutilizar hasta 10 colores personalizados guardados en este equipo.

## Workflows

El **grupo** es el dueño de los workflows y de las variables de proyecto. La ejecución apunta a una conexión; las credenciales nunca viven en el workflow — solo en la bolsa de secretos de la conexión.

## Actualizar el servidor

Los admins ven en **Ajustes → Tú en <organización>** la versión de North Server y, cuando sale una release nueva, el botón **Actualizar**. Al confirmar, el servidor:

1. hace una copia de la base de datos;
2. descarga la versión nueva (reintenta si la red se cae);
3. reinicia la API (fuera de servicio unos segundos) y comprueba que arrancó.

Si la versión nueva no arranca, el servidor vuelve solo a la anterior, con la base de datos como estaba, y el motivo aparece en Ajustes. Los miembros no ven este bloque, y cada actualización queda en la auditoría.

Si aparece "La actualización automática no está instalada", el servidor aún necesita el contenedor `north-updater`: quien administra el VPS lo instala una vez (pasos en `server/deploy/README.md`).
