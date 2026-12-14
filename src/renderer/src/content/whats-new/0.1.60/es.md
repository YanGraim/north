## Nueva interfaz

- **Historial nuevo:** cada fila muestra hora, cliente, elemento, qué pasó y el resultado, con filtro **Hoy / 7 días / 30 días / Todo**
- **Ajustes con menú de secciones:** el menú de la izquierda lleva directo a Perfil, Apariencia, Terminal, Actualizaciones y las demás
- **Pantallas más ordenadas:** detalles de conexión y de acceso, VPN, Inicio, Historial y Ajustes usan todo el ancho con tarjetas alineadas; ok y fallo se ven igual en toda la app; el menú de VPN en la barra superior muestra cuántas están conectadas y la dirección de cada una
- **Panel de clientes:** workspace arriba, buscar en todo, **Atajos** con **⌘1** a **⌘9**, **En uso ahora** con los clientes que tienen sesiones abiertas y la VPN conectada al pie
- **Página del cliente:** pestañas por ambiente, **Continuar** con los últimos elementos, una tabla separada en servidores, bases de datos, APIs y accesos, y al lado lo que requiere atención, las notas y la actividad
- **Detalles a página completa:** servidores y accesos se abren en lugar de la lista; **Esc** vuelve
- **Sesiones en tarjetas:** una, lado a lado, una sobre otra o cuadrícula de hasta cuatro, cada una con cliente, ambiente, carpeta, tamaño y tiempo conectado
- **Escribir en todas:** repite lo que escribes en las sesiones en pantalla; se bloquea cuando una es de producción
- **Nueva sección APIs** en la barra lateral para las colecciones; el terminal local ahora está en el **+** de la barra de pestañas

- **Prompt resaltado en el terminal:** cada línea como `root@servidor:~#` tiene una franja de color, para encontrar dónde empieza cada comando entre mucha salida

- **Contenedores renovado:** lista con filtro En ejecución/Detenidos y, al lado, gráficos de memoria y CPU, límite y logs del contenedor elegido
- **VPN en un clic:** cada VPN de la lista muestra su estado y tiene Conectar/Desconectar en su propia fila

- **Interfaz estandarizada:** botones con tamaños fijos, resaltado al pasar el ratón en todos los menús y elementos clicables, y las pantallas de configuración (como la de VPN) en tarjetas ordenadas

Consulta el capítulo [Resumen](overview) en el manual.

## Contenedores

- **Pantalla Contenedores:** ve y controla los contenedores Docker de tu máquina (Colima, OrbStack, Docker Desktop, Docker nativo o en WSL) agrupados por proyecto Compose, con CPU/memoria en vivo, logs, límite de memoria y limpieza de los detenidos hace más de 7 días

Consulta el capítulo [Contenedores](containers) del manual.
