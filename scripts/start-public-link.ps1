# Starts a public https link to the app (free Cloudflare quick tunnel, no account needed).
#
#   powershell -ExecutionPolicy Bypass -File scripts\start-public-link.ps1
#
# - starts the docker stack if it is not running
# - runs cloudflared on Windows itself (more stable than inside Docker Desktop)
# - the tunnel points at 127.0.0.1:8080: the public nginx entry without prometheus
# - prints the link, copies it to the clipboard and saves it to %LOCALAPPDATA%\OJI-EMS\public-link.txt
#
# The link works while this computer is on, awake and online. It changes every time the
# tunnel restarts (for example after a reboot): run this script again and share the new link.

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$dir = Join-Path $env:LOCALAPPDATA "OJI-EMS"
$exe = Join-Path $dir "cloudflared.exe"
$log = Join-Path $dir "tunnel.log"
$linkFile = Join-Path $dir "public-link.txt"
$version = "2025.11.1"

New-Item -ItemType Directory -Force -Path $dir | Out-Null

if (-not (Test-Path $exe)) {
    Write-Host "Downloading cloudflared $version (official release from github.com/cloudflare)..."
    $url = "https://github.com/cloudflare/cloudflared/releases/download/$version/cloudflared-windows-amd64.exe"
    Invoke-WebRequest -Uri $url -OutFile $exe -UseBasicParsing
}

Write-Host "Making sure the app is running..."
docker compose -f (Join-Path $root "docker-compose.yml") up -d --wait | Out-Null
if ($LASTEXITCODE -ne 0) { throw "docker compose failed. Is Docker Desktop running?" }

# stop a tunnel started earlier by this script (only our copy of cloudflared)
Get-Process cloudflared -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $exe } | Stop-Process -Force
Start-Sleep -Seconds 1
if (Test-Path $log) { Remove-Item $log -Force }

Write-Host "Starting the tunnel..."
Start-Process -FilePath $exe -WindowStyle Hidden -ArgumentList @(
    "tunnel", "--no-autoupdate", "--url", "http://127.0.0.1:8080", "--logfile", "`"$log`""
)

$link = $null
for ($i = 0; $i -lt 60 -and -not $link; $i++) {
    Start-Sleep -Seconds 1
    if (Test-Path $log) {
        $text = Get-Content $log -Raw
        if ($text -match "Registered tunnel connection" -and $text -match "(https://[a-z0-9-]+\.trycloudflare\.com)") {
            $link = $Matches[1]
        }
    }
}
if (-not $link) { throw "The tunnel did not start. See $log" }

Set-Content -Path $linkFile -Value $link -Encoding ascii
Set-Clipboard -Value $link
Write-Host ""
Write-Host "Public link (copied to the clipboard):" -ForegroundColor Green
Write-Host "  $link" -ForegroundColor Green
Write-Host ""
Write-Host "A brand-new link can take up to a minute before it opens everywhere."
Write-Host "Keep this computer on, awake and online. Stop it with scripts\stop-public-link.ps1"
