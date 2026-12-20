# Conexión MegalWeb ↔ PostgreSQL local

## Estado de esta rama
La rama `feature/bridge-postgres-20261217` contiene un adaptador server-side que convierte las consultas parametrizadas del ERP en llamadas HTTPS al Megal Bridge. Los handlers principales `/api/postgres`, `/api/gps` y `/api/locations` usan ese adaptador. `/api/erp` sigue siendo alias de `/api/postgres`.

El secreto `BRIDGE_SECRET` se lee exclusivamente en el servidor Vercel y se envía en el encabezado `x-bridge-secret`. Nunca se debe colocar en `index.html), JavaScript del navegador ni en el APK Android.

## Variables de entorno Vercel
Configurar en el proyecto MegalWeb (Preview para probar primero):
- `BRIDGE_URL=https://desktop-n26pq3a.tailcb7b7d.ts.net`
- `BRIDGE_SECRET`: mismo secreto fuerte que usa el Bridge en el PC.
- `ADMIN_PASSWORD`: contraseña administrativa de al menos 12 caracteres.
- `SESSION_SECRET`: secreto aleatorio de al menos 32 caracteres para firmar sesiones.

No guardar estos valores en Git. Tras cambiar variables, Vercel requiere un nuevo deployment.

## PC
- PostgreSQL 17, base `megal_erp`, puerto local 5432.
- Bridge en `C:\megal-bridge`, puerto 3000, escuchando solo en 127.0.0.1.
- Tailscale Funnel publica HTTPS hacia el puerto local 3000.
- Mantener el Bridge y Tailscale activos; si la PC se apaga o pierde internet, la base no estará disponible desde MegalWeb.

## Prueba segura
1. Comprobar `/health` del Bridge: informa solo estado del servicio.
2. Comprobar `/db-check` con el secreto desde una consola segura; debe indicar base `megal_erp`.
3. Probar primero en Preview y con operaciones de lectura.
4. No activar tráfico comercial ni eliminar la base anterior hasta validar tablas, columnas, tipos, secuencias y operaciones reales.
5. Nunca exponer PostgreSQL 5432 a internet.

## Copias de seguridad
Scripts:
- `scripts/backup-postgres.ps1`: crea backup custom de PostgreSQL 17, comprueba que `pg_restore --list` lo puede leer, calcula SHA-256, conserva 30 días en local y copia a carpeta externa sincronizada si está configurada.
- `scripts/install-backup-task.ps1`: programa ejecución diaria a las 02:00.
- `scripts/test-restore.ps1`: restaura un backup en una base separada `megal_erp_restore_test`; nunca borra ni modifica `megal_erp`.

Para que la tarea funcione sin pedir contraseña, configurar el archivo de credenciales de PostgreSQL del usuario Windows en:
`%APPDATA%\postgresql\pgpass.conf`

Formato de una línea:
`localhost:5432:megal_erp:postgres:CONTRASEÑA_POSTGRES`

Restringir permisos NTFS de ese archivo al usuario Windows correspondiente. No subirlo a Git ni compartirlo.

Para una copia fuera de la PC, configurar la variable de usuario `MEGAL_BACKUP_EXTERNAL` apuntando a una carpeta realmente sincronizada con OneDrive, Google Drive u otro proveedor. Si no existe esa configuración, el script deja constancia de que solo se hizo copia local. La sincronización debe verificarse desde el proveedor; copiar a una carpeta local no equivale a backup externo. Para validar una restauración completa, ejecutar `scripts/test-restore.ps1 -BackupPath 'C:\\MegalBackups\\archivo.backup'`; el script no sobrescribe una base de prueba preexistente.

## Límites que deben validarse antes de producción
- El Bridge recibe SQL parametrizado desde Vercel; el endpoint `/query` debe seguir protegido por secreto fuerte y HTTPS. No usarlo directamente desde el navegador.
- El esquema local fue creado previamente; las sentencias DDL heredadas del ERP deben revisarse contra el esquema real antes de habilitar operaciones de escritura.
- El GPS es el único módulo con datos operativos reales. Ventas, stock, remitos, clientes y recargas siguen siendo datos de prueba: no cargar saldos ficticios ni confundirlos con operaciones reales.
- El GPS necesita cola offline durable en Android e identificador idempotente por evento para no perder puntos cuando la PC/Bridge no esté disponible. Esta rama web no reemplaza esa mejora Android.
- La retención de GPS de 48 horas se mantiene en el handler principal. Los nuevos eventos conservan su timestamp de captura en `created_at`; los eventos vencidos que llegan desde la cola se confirman como expirados para que Android los retire.
- Cada punto Android lleva `event_id`; el backend crea una columna e índice único parcial para impedir duplicados cuando hay reintentos.
- El login de administrador ya está integrado en esta rama. Verificar en Preview que `ADMIN_PASSWORD` y `SESSION_SECRET` estén configuradas y probar inicio/cierre de sesión. El POST GPS queda abierto por compatibilidad del APK actual; debe añadirse autenticación específica del dispositivo antes de tratarlo como una API pública resistente a suplantación.
