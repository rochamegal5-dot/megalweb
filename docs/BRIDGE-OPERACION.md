# Conexión MegalWeb ↔ PostgreSQL local

## Arquitectura
La aplicación web usa el Megal Bridge por HTTPS para consultar la única base PostgreSQL local `megal_erp`. El secreto `BRIDGE_SECRET` solo existe en el servidor Vercel y en el archivo local del Bridge; nunca debe colocarse en el navegador, en `index.html` ni en el APK Android.

## Variables de entorno Vercel
- `BRIDGE_URL=https://desktop-n26pq3a.tailcb7b7d.ts.net`
- `BRIDGE_SECRET`: mismo secreto fuerte que usa el Bridge en el PC (mínimo 32 caracteres).
- `SESSION_SECRET`: secreto aleatorio de al menos 32 caracteres para firmar las cookies de sesión.
- `ADMIN_PASSWORD`: solo para el primer ingreso, mientras todavía no exista una credencial `admin` en PostgreSQL. Tras el primer ingreso correcto, la contraseña se guarda como hash scrypt en `megal_auth_credentials`; desde entonces el login consulta exclusivamente PostgreSQL y ya no depende de `ADMIN_PASSWORD`.

No guardar estos valores en Git. Después de cambiar variables, generar un nuevo deployment. Una vez confirmado el primer ingreso y que existe la fila `admin` en `megal_auth_credentials`, se puede quitar `ADMIN_PASSWORD` de Vercel. No quitar `SESSION_SECRET` ni `BRIDGE_SECRET`: cumplen funciones técnicas distintas de la contraseña del usuario.

## PC
- PostgreSQL 17, base `megal_erp`, puerto local 5432.
- Bridge en `C:\\megal-bridge`, puerto 3000, escuchando solo en 127.0.0.1.
- Tailscale Funnel publica HTTPS hacia el puerto local 3000.
- Mantener PostgreSQL, MegalBridge y Tailscale activos; si la PC se apaga o pierde internet, la base no estará disponible desde MegalWeb.

## Pruebas seguras
1. `/health` confirma que el Bridge está activo.
2. `/db-check`, enviado con `x-bridge-secret` desde una consola segura, debe indicar base `megal_erp`.
3. El login crea `megal_auth_credentials` si no existe y persiste el hash de la contraseña de administrador al primer ingreso correcto.
4. No exponer PostgreSQL 5432 a Internet. Las consultas del ERP pasan por `/query`, protegido por `BRIDGE_SECRET` y HTTPS.

## Copias de seguridad
Scripts:
- `scripts/backup-postgres.ps1`: crea backup custom de PostgreSQL 17, comprueba que `pg_restore --list` lo puede leer, calcula SHA-256, conserva 30 días en local y copia a carpeta externa sincronizada si está configurada.
- `scripts/install-backup-task.ps1`: programa ejecución diaria.
- `scripts/test-restore.ps1`: restaura un backup en una base separada `megal_erp_restore_test`; nunca borra ni modifica `megal_erp`.

## Límites operativos
- El GPS es el único módulo con datos operativos reales. No modificar `gps_locations`, `puntos_ref`, `puntos_ruta` ni `repartidores` durante esta corrección.
- Ventas, stock, remitos, clientes y recargas siguen siendo datos de prueba.
- La retención GPS de 48 horas, la idempotencia por `event_id` y el comportamiento de Android deben mantenerse sin cambios.
