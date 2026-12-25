$ErrorActionPreference = 'Stop'
$root = (Resolve-Path $PSScriptRoot).Path
$rootPrefix = $root.TrimEnd('\', '/') + [IO.Path]::DirectorySeparatorChar
$homeUrl = 'http://localhost:8000/MonCards/index.html'
$alreadyRunning = $false
try {
  $existing = Invoke-WebRequest -UseBasicParsing $homeUrl -TimeoutSec 2
  $alreadyRunning = $existing.StatusCode -eq 200 -and $existing.Content.Contains('MONCARDS')
} catch {
  $alreadyRunning = $false
}
if ($alreadyRunning) {
  Write-Host 'O MonCards já está rodando. Abrindo http://localhost:8000/MonCards/'
  Start-Process $homeUrl
  return
}

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add('http://localhost:8000/')
try {
  $listener.Start()
} catch {
  $listener.Close()
  throw "Não foi possível iniciar o servidor na porta 8000. Ela está sendo usada por outro aplicativo. Feche esse servidor e tente novamente. Detalhes: $($_.Exception.Message)"
}
Write-Host 'MonCards local em http://localhost:8000/MonCards/ (modo local de desenvolvimento, sem Supabase)'
Write-Host 'Mantenha esta janela aberta. Pressione Ctrl+C para encerrar.'
Start-Process $homeUrl
$types = @{
  '.html'='text/html; charset=utf-8'; '.js'='text/javascript; charset=utf-8';
  '.css'='text/css; charset=utf-8'; '.json'='application/json; charset=utf-8';
  '.webmanifest'='application/manifest+json'; '.svg'='image/svg+xml';
  '.webp'='image/webp'; '.png'='image/png'; '.jpg'='image/jpeg'; '.jpeg'='image/jpeg';
  '.txt'='text/plain; charset=utf-8'; '.md'='text/plain; charset=utf-8'
}
try {
  while ($listener.IsListening) {
    $context = $listener.GetContext()
    try {
      $relative = [Uri]::UnescapeDataString($context.Request.Url.AbsolutePath.TrimStart('/'))
      if ([string]::IsNullOrWhiteSpace($relative)) { $relative = 'index.html' }
      $candidate = [IO.Path]::GetFullPath((Join-Path $root $relative))
      if (Test-Path -LiteralPath $candidate -PathType Container) { $candidate = Join-Path $candidate 'index.html' }
      if (-not $candidate.StartsWith($rootPrefix, [StringComparison]::OrdinalIgnoreCase) -or -not (Test-Path -LiteralPath $candidate -PathType Leaf)) {
        $context.Response.StatusCode = 404
        $bytes = [Text.Encoding]::UTF8.GetBytes('Not found')
        $context.Response.OutputStream.Write($bytes, 0, $bytes.Length)
      } else {
        $bytes = [IO.File]::ReadAllBytes($candidate)
        $extension = [IO.Path]::GetExtension($candidate).ToLowerInvariant()
        $context.Response.ContentType = if ($types.ContainsKey($extension)) { $types[$extension] } else { 'application/octet-stream' }
        $context.Response.ContentLength64 = $bytes.Length
        $context.Response.Headers['Cache-Control'] = 'no-store'
        $context.Response.OutputStream.Write($bytes, 0, $bytes.Length)
      }
    } catch {
      $context.Response.StatusCode = 500
    } finally {
      $context.Response.Close()
    }
  }
} finally {
  $listener.Stop()
  $listener.Close()
}
