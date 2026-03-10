Compressing static assets for faster delivery

Goal
- Provide commands and guidance to generate compressed versions of CSS/JS assets (gzip and brotli) that can be served by your web server for much smaller transfer sizes.

Gzip (recommended for broad compatibility)
- Linux / WSL / macOS:

```bash
# create .gz files next to original assets
for f in *.css *.js; do gzip -k -9 -f "$f"; done
```

- Windows PowerShell:

```powershell
Get-ChildItem -Path . -Include *.css,*.js -File | ForEach-Object { "Compressing $_"; Compress-Archive -LiteralPath $_.FullName -DestinationPath ($_.FullName + '.zip') }
# Note: PowerShell doesn't ship gzip CLI by default; use WSL or install gzip utilities.
```

Brotli (better compression, recommended when supported)
- Install brotli (Linux / WSL / macOS): `sudo apt install brotli` or `brew install brotli`

```bash
for f in *.css *.js; do brotli -f -q 11 -k "$f"; done
```

Server configuration
- Configure your web server (nginx, Apache, CDN) to serve `.br` or `.gz` files when the client supports them. Example nginx snippet:

```
location ~* \.(js|css)$ {
    add_header Vary Accept-Encoding;
    gzip_static on; # serve precompressed .gz when available
    brotli on;      # if compiled with brotli support
    brotli_static on;
}
```

Notes
- Keep original files present; precompressed versions should be named `file.css.gz` and `file.css.br` and served based on `Accept-Encoding` header.
- For local testing, many dev servers (http-server, nginx) can be configured to serve precompressed assets.
- Also consider HTTP/2 or HTTP/3 which benefit from fewer requests; compression still valid.

Optional: build-step automation
- Add a small npm script using `brotli`/`gzip` packages to generate artifacts during your CI build.

Example npm script (package.json):

```json
"scripts": {
  "compress": "for f in ./dist/*.{js,css}; do brotli -q 11 -k $f; gzip -9 -k $f; done"
}
```
