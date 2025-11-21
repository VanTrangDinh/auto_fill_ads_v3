# PowerShell script to create simple PNG icons
# This creates simple solid color icons with text "A"

Add-Type -AssemblyName System.Drawing

function Create-Icon {
    param(
        [int]$Size
    )
    
    # Create bitmap
    $bitmap = New-Object System.Drawing.Bitmap($Size, $Size)
    $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
    $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    
    # Draw gradient background (simple linear gradient)
    $brush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
        [System.Drawing.Point]::new(0, 0),
        [System.Drawing.Point]::new($Size, $Size),
        [System.Drawing.Color]::FromArgb(102, 126, 234),  # #667eea
        [System.Drawing.Color]::FromArgb(118, 75, 162)    # #764ba2
    )
    $graphics.FillRectangle($brush, 0, 0, $Size, $Size)
    
    # Draw "A" text
    $font = New-Object System.Drawing.Font("Arial", ($Size * 0.6), [System.Drawing.FontStyle]::Bold)
    $textBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::White)
    
    # Measure text
    $textSize = $graphics.MeasureString("A", $font)
    $x = ($Size - $textSize.Width) / 2
    $y = ($Size - $textSize.Height) / 2
    
    # Draw text
    $graphics.DrawString("A", $font, $textBrush, $x, $y)
    
    # Save
    $iconPath = "icons\icon$Size.png"
    $bitmap.Save($iconPath, [System.Drawing.Imaging.ImageFormat]::Png)
    
    # Cleanup
    $graphics.Dispose()
    $bitmap.Dispose()
    $brush.Dispose()
    $font.Dispose()
    $textBrush.Dispose()
    
    Write-Host "✅ Created $iconPath ($Size x $Size)"
}

# Create icons directory if it doesn't exist
if (-not (Test-Path "icons")) {
    New-Item -ItemType Directory -Path "icons" | Out-Null
}

# Create icons
Create-Icon -Size 16
Create-Icon -Size 48
Create-Icon -Size 128

Write-Host "`n🎉 All icons created successfully!"

