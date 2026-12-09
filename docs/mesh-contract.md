# Contrato de Mallas 3D (`mesh_node_name`)

Este documento define el contrato exacto entre los nombres de los objetos/nodos dentro de los modelos 3D (`.glb` y `FallbackJet`) y la columna `mesh_node_name` de la tabla `aircraft_components` en PostgreSQL.

## Reglas obligatorias

1. Nombres en **`snake_case`**, minúsculas, sin espacios ni acentos.
2. **Un material independiente por pieza** (nunca compartir material entre piezas, para poder colorear cada una de forma independiente en el mapa de calor).
3. Aplicar transformaciones antes de exportar (`Ctrl+A → All Transforms` en Blender).
4. Peso por archivo `.glb`: **< 10 MB** (ideal **< 5 MB**) con compresión **Draco**.
5. Cada aeronave tiene exactamente **6 componentes comunes + 1 componente específico opcional (máximo 7)**.

## Componentes comunes (todas las aeronaves)

| `mesh_node_name` | Nombre en UI (`component_name`) | Tipo (`fatigue_profiles`) | Impulsor principal |
|---|---|---|---|
| `fuselage` | Fuselaje | `FUSELAGE` | Mixto (G + temperatura) |
| `left_wing` | Ala izquierda | `WING` | Fuerzas G |
| `right_wing` | Ala derecha | `WING` | Fuerzas G |
| `engines` | Motores | `ENGINE` | Temperatura |
| `landing_gear` | Tren de aterrizaje | `LANDING_GEAR` | Nº de aterrizajes |
| `avionics_nose` | Aviónica / morro | `AVIONICS` | Horas de vuelo |

## Componente específico opcional (máximo 1)

| Aeronave | `mesh_node_name` | Nombre en UI | Tipo (`fatigue_profiles`) |
|---|---|---|---|
| Eurofighter Typhoon (C.16) | `canards` | Planos canard | `CONTROL_SURFACE` |
| EF-18 Hornet (C.15) | `vertical_stabilizers` | Estabilizadores verticales | `CONTROL_SURFACE` |
| AV-8B Harrier II Plus (VA.2) | `nozzles` | Toberas orientables | `NOZZLE` |
| Northrop F-5 (AE.9) | *(ninguno)* | — | — |
