# Tiny static file server for local play (localhost only). Usage: start.bat, then open http://localhost:5190/
param([int]$Port = 5190)
$root = [IO.Path]::GetFullPath($PSScriptRoot).TrimEnd('\') + '\'
$mime = @{ '.html'='text/html; charset=utf-8'; '.js'='text/javascript; charset=utf-8'; '.css'='text/css; charset=utf-8'; '.json'='application/json; charset=utf-8'; '.jpg'='image/jpeg'; '.png'='image/png'; '.svg'='image/svg+xml'; '.md'='text/plain; charset=utf-8' }
$l = New-Object Net.HttpListener
$l.Prefixes.Add("http://localhost:$Port/")
$l.Start()
Write-Host "Kanpur running at http://localhost:$Port/  (Ctrl+C to stop)"
try {
  while ($l.IsListening) {
    $c = $l.GetContext()
    try {
      $p = [Uri]::UnescapeDataString($c.Request.Url.AbsolutePath).TrimStart('/')
      if ($p -eq '' -or $p.EndsWith('/')) { $p += 'index.html' }
      $f = [IO.Path]::GetFullPath([IO.Path]::Combine($root, $p))
      if ($f.StartsWith($root, [StringComparison]::OrdinalIgnoreCase) -and [IO.File]::Exists($f)) {
        $b = [IO.File]::ReadAllBytes($f)
        $t = $mime[[IO.Path]::GetExtension($f).ToLower()]
        if (-not $t) { $t = 'application/octet-stream' }
        $c.Response.ContentType = $t
        $c.Response.Headers.Add('Cache-Control', 'no-cache')
        $c.Response.ContentLength64 = $b.Length
        if ($c.Request.HttpMethod -ne 'HEAD') { $c.Response.OutputStream.Write($b, 0, $b.Length) }
      } else { $c.Response.StatusCode = 404 }
    } catch { Write-Host "error: $_" } finally { try { $c.Response.Close() } catch {} }
  }
} finally { $l.Stop() }
