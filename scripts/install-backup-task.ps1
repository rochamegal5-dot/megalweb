# Ejecutar una vez desde PowerShell para programar el backup diario a las 02:00.
$ErrorActionPreference = "Stop"
$Script = Join-Path $PSScriptRoot "backup-postgres.ps1"
if (!(Test-Path $Script)) { throw "No se encuentra $Script" }

$TaskName = "Megal ERP - Backup PostgreSQL diario"
$PowerShell = "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe"
$Action = New-ScheduledTaskAction -Execute $PowerShell -Argument "-NoProfile -ExecutionPolicy Bypass -File `"$Script`""
$Trigger = New-ScheduledTaskTrigger -Daily -At 2:00AM
$Settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Hours 1)
Register-ScheduledTask -TaskName $TaskName -Action $Action -Trigger $Trigger -Settings $Settings -Description "Backup diario de megal_erp y copia a carpeta externa sincronizada." -Force | Out-Null
Write-Host "Tarea programada: $TaskName"
Write-Host "La PC debe estar encendida. Configurá PGPASSFILE para ejecución sin intervención."
