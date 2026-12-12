"""Fonts for the shop display, keepsake photo and closing card."""
import os
from pathlib import Path
from PIL import ImageFont


def font(n, style='Arial Bold'):
    directory = Path(os.environ.get('DW_FONT_DIR', '/System/Library/Fonts/Supplemental'))
    path = directory / (style + '.ttf')
    if not path.exists():
        raise FileNotFoundError(f'Provide {style}.ttf in DW_FONT_DIR')
    return ImageFont.truetype(str(path), n)
