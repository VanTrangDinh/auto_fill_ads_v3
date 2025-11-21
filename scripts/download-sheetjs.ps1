# PowerShell script to download SheetJS library
$SHEETJS_URL = "https://cdn.sheetjs.com/xlsx-0.20.1/package/dist/xlsx.full.min.js"
$OUTPUT_DIR = Join-Path $PSScriptRoot "..\libs"
$OUTPUT_FILE = Join-Path $OUTPUT_DIR "xlsx.full.min.js"

# Create libs directory if it doesn't exist
if (-not (Test-Path $OUTPUT_DIR)) {
    New-Item -ItemType Directory -Path $OUTPUT_DIR -Force | Out-Null
}

Write-Host "Downloading SheetJS library..." -ForegroundColor Cyan

try {
    Invoke-WebRequest -Uri $SHEETJS_URL -OutFile $OUTPUT_FILE -UseBasicParsing
    Write-Host "✓ SheetJS library downloaded to $OUTPUT_FILE" -ForegroundColor Green
} catch {
    Write-Host "✗ Error downloading SheetJS: $_" -ForegroundColor Red
    exit 1
}


