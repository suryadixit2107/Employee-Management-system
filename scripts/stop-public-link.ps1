# Stops the public link started by start-public-link.ps1. The app itself keeps running.
#   powershell -ExecutionPolicy Bypass -File scripts\stop-public-link.ps1
$exe = Join-Path $env:LOCALAPPDATA "OJI-EMS\cloudflared.exe"
$running = Get-Process cloudflared -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $exe }
if ($running) {
    $running | Stop-Process -Force
    Write-Host "Public link stopped."
} else {
    Write-Host "No public link is running."
}
