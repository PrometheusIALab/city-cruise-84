"""Crea el ZIP de Direct Upload sin herramientas de desarrollo ni datos crudos."""
from argparse import ArgumentParser
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
ROOT=Path(__file__).resolve().parent.parent
FILES=[
    'index.html','manifest.json','sw.js','icon-192.png','icon-512.png',
    'maps/vector-city.js','maps/tucuman-data.js','maps/tucuman.json','maps/casa-gobierno.png','maps/catedral.png','maps/san-francisco.png','maps/casa-historica.png','maps/teatro-san-martin.png','maps/plaza-independencia.png','maps/estatua.png','maps/colectivo.png','maps/portada.jpg',
    'maps/ODbL.txt','maps/ODbL-1.0.txt','maps/font.css','maps/font.ttf','maps/OFL-PressStart2P.txt'
]
def main():
    p=ArgumentParser(description=__doc__)
    p.add_argument('destino',type=Path)
    dst=p.parse_args().destino
    for f in FILES:
        if not (ROOT/f).is_file(): raise SystemExit('Falta '+f)
    with ZipFile(dst,'w',ZIP_DEFLATED,compresslevel=9) as z:
        for f in FILES:z.write(ROOT/f,f)
    print(dst)
if __name__ == '__main__': main()
