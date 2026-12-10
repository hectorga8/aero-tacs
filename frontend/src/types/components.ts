/**
 * Contrato de nombres de pieza (mesh_node_name).
 * Deben coincidir EXACTAMENTE con los nombres de los objetos del .glb
 * y con la columna aircraft_components.mesh_node_name de la base de datos.
 */
export const COMPONENT_KEYS = [
  "fuselage",
  "left_wing",
  "right_wing",
  "engines",
  "landing_gear",
  "avionics_nose",
  "tail_surfaces",
] as const;

export type ComponentKey = (typeof COMPONENT_KEYS)[number];

export const COMPONENT_LABELS: Record<ComponentKey, string> = {
  fuselage: "Fuselaje",
  left_wing: "Ala izquierda",
  right_wing: "Ala derecha",
  engines: "Motores",
  landing_gear: "Tren de aterrizaje",
  avionics_nose: "Aviónica / morro",
  tail_surfaces: "Superficies de cola",
};

/** Porcentaje de fatiga (0-100) por pieza. */
export type FatigueMap = Record<ComponentKey, number>;

export function emptyFatigue(): FatigueMap {
  return {
    fuselage: 0,
    left_wing: 0,
    right_wing: 0,
    engines: 0,
    landing_gear: 0,
    avionics_nose: 0,
    tail_surfaces: 0,
  };
}
