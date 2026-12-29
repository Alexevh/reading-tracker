# Isla del mapa de aventura

`isla.py` modela la isla completa por código en Blender (terreno, bosques, edificios) y la renderiza dos veces con la misma cámara: de día y de noche. No usa texturas ni modelos externos.

`AdventureMap.tsx` muestra la noche y descubre el día con una máscara alrededor de cada región desbloqueada y del viajero. Rótulos, camino y marcadores son SVG, ubicados con `isla.json`: la proyección de la cámara en unidades de un lienzo de 1000 × 560.

```bash
blender -b --factory-startup -P isla.py -- <salida> 1400 32 ambas   # borrador
blender -b --factory-startup -P isla.py -- <dia> 2400 128 dia       # finales
blender -b --factory-startup -P isla.py -- <noche> 2400 128 noche
python empaquetar.py <dia> <noche>
```

Día y noche tienen que salir del mismo código y ancho: si cambia el terreno, hay que renderizar las dos.
