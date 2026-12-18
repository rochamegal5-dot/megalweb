# Copia de seguridad diaria de Megal ERP (PostgreSQL 17)
$ErrorActionPreference = "Stop"

$PgBin = "C:\Program Files\PostgreSQL\17\bin"
$PgDump = Join-Path $PgBin "pg_dump.exe"
$PgRestore = Join-Path $PgBin "pg_restore.exe"
$Root = "C:\MegalBackups"
$Db = "megal_erp"
$HostName = "localhost"
$Port = "5432"
$User = "postgres"

New-Item -ItemType Directory -Force -Path $Root | Out-Null
$Log = Join-Path $Root "backup.log"
$Stamp = Get-Date -Format "yyyyMMdd_HHmmss"
$Final = Join-Path $Root "megal_erp_$Stamp.backup"
$Temp = "$Final.tmp"

function Write-Log([string]$Message) {
  Add-Content -Path $Log -Value "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') $Message"
}

if (!(Test-Path $PgDump) -or !(Test-Path $PgRestore)) {
  throw "No se encuentran pg_dump/pg_restore de PostgreSQL 17."
}

$PassFile = Join-Path $env:APPDATA "postgresql\pgpass.conf"
if (Test-Path $PassFile) {
  $env:PGPASSFILE = $PassFile
}

try {
  Write-Log "Inicio de backup de $Db."
  & $PgDump --no-password -h $HostName -p $Port -U $User -d $Db -F c -Z 6 -f $Temp
  if ($LASTEXITCODE -ne 0) { throw "pg_dump terminó con código $LASTEXITCODE." }

  # Verifica que el archivo sea legible antes de conservarlo.
  & $PgRestore --list $Temp | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "pg_restore no pudo leer el backup." }

  Move-Item -Force $Temp $Final
  $Hash = (Get-FileHash -Algorithm SHA256 $Final).Hash
  Set-Content -Path "$Final.sha256" -Value "$Hash  $(Split-Path $Final -Leaf)"
  Write-Log "Backup local verificado: $Final (SHA256 $Hash)."

  # Copia externa: carpeta sincronizada en la nube (OneDrive, Google Drive, etc.).
  $External = $env:MEGAL_BACKUP_EXTERNAL
  if ([string]::IsNullOrWhiteSpace($External) -and $env:OneDrive) {
    $External = Join-Path $env:OneDrive "MegalBackups"
  }
  if (![string]::IsNullOrWhiteSpace($External)) {
    New-Item -ItemType Directory -Force -Path $External | Out-Null
    Copy-Item -Force $Final "$External\"
    Copy-Item -Force "$Final.sha256" "$External\"
    Write-Log "Copia externa enviada a carpeta sincronizada: $External."
  } else {
    Write-Log "ADVERTENCIA: no hay carpeta externa configurada; solo existe copia local."
  }

  # Retención local de 30 días; no borra copias de la carpeta externa.
  Get-ChildItem $Root -Filter "megal_erp_*.backup" -File |
    Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-30) } |
    Remove-Item -Force
  Get-ChildItem $Root -Filter "megal_erp_*.backup.sha256" -File |
    Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-30) } |
    Remove-Item -Force

  Write-Log "Proceso finalizado correctamente."
} catch {
  if (Test-Path $Temp) { Remove-Item -Force $Temp }
  Write-Log "ERROR: $($_.Exception.Message)"
  throw
}
