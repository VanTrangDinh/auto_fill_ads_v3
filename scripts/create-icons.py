#!/usr/bin/env python3
"""
Simple script to create PNG icons for Chrome Extension
Requires: pip install Pillow
"""

try:
    from PIL import Image, ImageDraw, ImageFont
    import os
    import sys

    def create_icon(size):
        # Create image with gradient background
        img = Image.new('RGB', (size, size), color='#667eea')
        draw = ImageDraw.Draw(img)
        
        # Draw gradient-like background (simple version)
        for y in range(size):
            ratio = y / size
            r1, g1, b1 = int(0x66), int(0x7e), int(0xea)  # #667eea
            r2, g2, b2 = int(0x76), int(0x4b), int(0xa2)  # #764ba2
            
            r = int(r1 + (r2 - r1) * ratio)
            g = int(g1 + (g2 - g1) * ratio)
            b = int(b1 + (b2 - b1) * ratio)
            
            draw.line([(0, y), (size, y)], fill=(r, g, b))
        
        # Draw "A" letter
        try:
            # Try to use default font
            font_size = int(size * 0.6)
            font = ImageFont.truetype("arial.ttf", font_size)
        except:
            try:
                font = ImageFont.truetype("C:/Windows/Fonts/arial.ttf", font_size)
            except:
                # Fallback to default font
                font = ImageFont.load_default()
        
        # Get text bounding box
        bbox = draw.textbbox((0, 0), "A", font=font)
        text_width = bbox[2] - bbox[0]
        text_height = bbox[3] - bbox[1]
        
        # Draw text centered
        position = ((size - text_width) // 2, (size - text_height) // 2 - bbox[1])
        draw.text(position, "A", fill="white", font=font)
        
        return img

    # Create icons directory if it doesn't exist
    icons_dir = "../icons"
    if not os.path.exists(icons_dir):
        os.makedirs(icons_dir)
    
    # Create icons
    sizes = [16, 48, 128]
    for size in sizes:
        icon = create_icon(size)
        icon_path = os.path.join(icons_dir, f"icon{size}.png")
        icon.save(icon_path, "PNG")
        print(f"✅ Created {icon_path} ({size}x{size})")
    
    print("\n🎉 All icons created successfully!")
    
except ImportError:
    print("❌ Pillow is not installed.")
    print("Please install it with: pip install Pillow")
    sys.exit(1)
except Exception as e:
    print(f"❌ Error: {e}")
    sys.exit(1)

