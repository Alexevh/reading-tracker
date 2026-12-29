"""Convierte los render de isla.py a WebP y copia la proyección. python empaquetar.py <carpeta dia> <carpeta noche>"""
import shutil, sys
from pathlib import Path
from PIL import Image
src = Path(__file__).resolve().parents[2] / 'src' / 'assets' / 'mapa'
src.mkdir(parents=True, exist_ok=True)
for folder, name in zip(sys.argv[1:3], ('dia', 'noche')):
    Image.open(Path(folder) / f'{name}.png').convert('RGB').save(src / f'{name}.webp', quality=84, method=6)
    print(name, (src / f'{name}.webp').stat().st_size // 1024, 'KB')
shutil.copy(Path(sys.argv[1]) / 'isla.json', src / 'isla.json')
