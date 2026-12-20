param(
  [Parameter(Mandatory=$true)]
  [string]$BackupPath
)

$ErrorActionPreference = "Stop"
$PgBin = "C:\Program Files\PostgreSQL\17\bin"
$Createdb = Join-Path $PgBin "createdb.exe"
$PgRestore = Join-Path $PgBin "pg_restore.exe"
$Psql = Join-Path $PgBin "psql.exe"
$HostName = "localhost"
$Port = "5432"
$User = "postgres"
$TestDb = "megal_erp_restore_test"

$PassFile = Join-Path $env:APPDATA "postgresql\pgpass.conf"
if (Test-Path $PassFile) { $env:PGPASSFILE = $PassFile }

if (!(Test-Path $BackupPath)) { throw "No existe el backup: $BackupPath" }
foreach ($exe in @($Createdb,$PgRestore,$Psql)) {
  if (!(Test-Path $exe)) { throw "No se encuentra: $exe" }
}

# Nunca elimina una base de prueba anterior ni toca megal_erp.
$exists = & $Psql --no-password -h $HostName -p $Port -U $User -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='$TestDb'"
if ($LASTEXITCODE -ne 0) { throw "No se pudo consultar PostgreSQL." }
if ($exists.Trim() -eq "1") { throw "La base $TestDb ya existe. No se modifica ni se elimina." }

& $Createdb --no-password -h $HostName -p $Port -U $User --template=template0 $TestDb
if ($LASTEXITCODE -ne 0) { throw "No se pudo crear la base temporal $TestDb." }

& $PgRestore --no-password --exit-on-error -h $HostName -p $Port -U $User -d $TestDb $BackupPath
if ($LASTEXITCODE -ne 0) { throw "La restauración de prueba falló. La base temporal se conserva para diagnóstico." }

$tables = & $Psql --no-password -h $HostName -p $Port -U $User -d $TestDb -tAc "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE'"
if ($LASTEXITCODE -ne 0) { throw "La restauración terminó, pero no se pudo verificar la cantidad de tablas." }
Write-Host "RESTORE DE PRUEBA CORRECTO: $tables tablas en $TestDb."
Write-Host "La base original megal_erp no fue modificada."
