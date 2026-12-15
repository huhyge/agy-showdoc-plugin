$ErrorActionPreference = 'Stop'

$Repo = 'huhyge/agy-showdoc-plugin'
$PluginDirName = 'showdoc'
$DownloadUrl = "https://github.com/$Repo/releases/latest/download/agy-showdoc-plugin.zip"
$TargetDir = Join-Path $HOME ".gemini\config\plugins\$PluginDirName"

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  throw 'Node.js (>= 18) is required on PATH before installing this plugin.'
}

if (Test-Path $TargetDir) {
  $item = Get-Item $TargetDir -Force
  if ($item.LinkType) {
    throw "Target directory '$TargetDir' is a $($item.LinkType) pointing to '$($item.Target)'. Remove the link first or update via git."
  }
}

$TmpZip = Join-Path $env:TEMP ("agy-showdoc-plugin-" + [Guid]::NewGuid().ToString('N') + ".zip")
try {
  Write-Host "Downloading $DownloadUrl ..."
  Invoke-WebRequest -Uri $DownloadUrl -OutFile $TmpZip -UseBasicParsing
  New-Item -ItemType Directory -Path $TargetDir -Force | Out-Null
  Expand-Archive -LiteralPath $TmpZip -DestinationPath $TargetDir -Force
  $manifest = Get-Content (Join-Path $TargetDir 'plugin.json') -Raw | ConvertFrom-Json
  Write-Host "Installed $($manifest.displayName) v$($manifest.version) to $TargetDir"
  Write-Host "Refresh MCP Servers or restart Antigravity to activate."
} finally {
  if (Test-Path $TmpZip) { Remove-Item $TmpZip -Force -ErrorAction SilentlyContinue }
}
