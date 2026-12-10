# Contrato de mallas 3D (`mesh_node_name`)

## ¿Qué es este documento?

El visor 3D y la base de datos no se conocen entre sí: solo comparten **nombres**.
Cada pieza del avión tiene una fila en la tabla `aircraft_components` con su porcentaje de
fatiga y un campo `mesh_node_name` (por ejemplo `left_wing`). El visor busca en el modelo 3D
el objeto que se llama **exactamente** igual y lo colorea según ese porcentaje.

Si el nombre en el modelo y el de la base de datos no coinciden, esa pieza no se colorea.
Este archivo fija los nombres válidos y las reglas que debe cumplir cualquier modelo antes
de entrar en el proyecto. Lo usan tres sitios a la vez, y los tres deben usar los mismos nombres:

1. Los modelos `.glb` (se renombran en Blender).
2. `FallbackJet` (el avión esquemático hecho por código).
3. La tabla `aircraft_components` (datos iniciales / seed).

## Piezas del contrato

Cada aeronave tiene **6 piezas comunes y 1 pieza específica opcional (máximo 7)**.
El tren de aterrizaje es opcional por aeronave: si el modelo no lo trae, esa aeronave
se queda sin `landing_gear` (no se modela a mano). Al menos 2 de las 4 aeronaves deben tenerlo.

### Piezas comunes

| `mesh_node_name` | Nombre en la interfaz | Tipo de fatiga (`fatigue_profiles`) | Qué la desgasta |
|---|---|---|---|
| `fuselage` | Fuselaje | `FUSELAGE` | Mixto (G y temperatura) |
| `left_wing` | Ala izquierda | `WING` | Fuerzas G |
| `right_wing` | Ala derecha | `WING` | Fuerzas G |
| `engines` | Motores | `ENGINE` | Temperatura |
| `landing_gear` | Tren de aterrizaje | `LANDING_GEAR` | Número de aterrizajes |
| `avionics_nose` | Aviónica / morro | `AVIONICS` | Horas de vuelo |

### Pieza específica opcional (máximo una por aeronave)

Se elige según lo que el modelo permita aislar con facilidad.

| `mesh_node_name` | Nombre en la interfaz | Tipo de fatiga | Cuándo usarla |
|---|---|---|---|
| `canards` | Planos canard | `CONTROL_SURFACE` | Aeronaves con planos delanteros |
| `vertical_stabilizers` | Estabilizadores verticales | `CONTROL_SURFACE` | Derivas verticales dobles |
| `tail_surfaces` | Superficies de cola | `CONTROL_SURFACE` | Cola con derivas y estabilizadores horizontales, en un único objeto |
| `nozzles` | Toberas orientables | `NOZZLE` | Aeronaves V/STOL |

## Reglas obligatorias para cada modelo

1. **Nombres exactos:** `snake_case`, minúsculas, sin espacios, sin acentos y **sin sufijos
   de Blender** como `.001`. Three.js elimina los puntos de los nombres, así que
   `left_wing.001` se convertiría en `left_wing001` y no se encontraría.
2. **Jerarquía plana:** cada pieza es un objeto de primer nivel. Sin objetos vacíos
   (*Empty*) ni relaciones padre-hijo entre piezas.
3. **Materiales y texturas:** no se tocan. Una pieza puede tener varios materiales (se carga
   como un grupo con un hijo por material). No hace falta un material por pieza: el código clona
   el material de cada malla al cargar, así que colorear una pieza no afecta a otra.
4. **Transformaciones aplicadas** antes de exportar (`Object → Apply → All Transforms`).
5. **Escala realista y homogénea:** unos 15–19 m de largo, igual en las 4 aeronaves.
6. **Orientación homogénea:** `+Y` hacia arriba y el morro apuntando siempre al mismo eje en
   todos los modelos. Convención del proyecto: morro hacia `+Z`, y "izquierda" y "derecha"
   desde el punto de vista del piloto mirando hacia delante. Comprobar visualmente en el visor.
7. **Sin extras:** el `.glb` final no incluye animaciones, esqueletos (*Armature*), cámaras,
   luces, pilotos, armas ni escenario.
8. **Peso:** menos de 10 MB (ideal menos de 5 MB). Compresión de geometría **meshopt** y
   texturas **WebP**. No se usa Draco, porque su decodificador se descarga de un servidor externo.
9. **Licencia:** solo CC0 o CC-BY. Atribución completa en [`CREDITS.md`](../CREDITS.md).

## Cómo se prepara un modelo (resumen)

1. Importar el `.glb` en Blender.
2. Aplanar la jerarquía y borrar los objetos vacíos.
3. Escalar al tamaño real y aplicar transformaciones.
4. Agrupar los objetos en las piezas del contrato (`Object → Join`) y renombrarlas.
5. Exportar como `glTF Binary (.glb)` con **Animation desmarcado**.
6. Optimizar sin fusionar ni simplificar nada (así se conservan las piezas):

```
npx @gltf-transform/cli optimize ENTRADA_raw.glb SALIDA.glb --compress meshopt --texture-compress webp --flatten false --join false --simplify false --palette false
```

## Cómo comprobar un modelo

- Abrirlo en <https://threejs.org/editor> y revisar el árbol de la escena: deben aparecer las
  piezas del contrato con sus nombres exactos y nada más de primer nivel.
- Cargarlo en el visor de prueba: ninguna pieza del contrato debe mostrar el aviso
  «No se encontró…» y cada deslizador debe iluminar solo su pieza, conservando las texturas.
- Comprobar que "izquierda" y "derecha" no están intercambiadas.

> Nota: un objeto con varios materiales aparece en el editor como un grupo con hijos llamados
> `Object_123`, `Object_123_1`… Es normal; solo importa el nombre del grupo.

## Estado de los modelos

| Aeronave | Archivo | Piezas | Peso | Estado |
|---|---|---|---|---|
| F-22 Raptor | `F22_01.glb` | `fuselage`, `left_wing`, `right_wing`, `engines`, `landing_gear`, `avionics_nose`, `tail_surfaces` (7) | 1,9 MB | Preparado |
| Aeronave 2 | — | — | — | Pendiente de elegir modelo |
| Aeronave 3 | — | — | — | Pendiente de elegir modelo |
| Aeronave 4 | — | — | — | Pendiente de elegir modelo |

La flota es ficticia y se define según los modelos disponibles; ver `CLAUDE.md`.
