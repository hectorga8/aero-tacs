import type { ComponentDiagnostics } from '../types/aircraft';
import {
  COMPONENT_KEYS,
  emptyFatigue,
  type ComponentKey,
  type FatigueMap,
} from '../types/components';

const VALID_KEYS: ReadonlySet<string> = new Set<string>(COMPONENT_KEYS);

function isComponentKey(name: string): name is ComponentKey {
  return VALID_KEYS.has(name);
}

/**
 * Convierte los componentes devueltos por la API al mapa de fatiga del visor 3D.
 * Las piezas del contrato ausentes quedan en 0 y los nodos desconocidos se ignoran.
 */
export function diagnosticsToFatigueMap(
  components: readonly Pick<ComponentDiagnostics, 'mesh_node_name' | 'fatigue_percentage'>[]
): FatigueMap {
  const map = emptyFatigue();
  for (const component of components) {
    if (isComponentKey(component.mesh_node_name)) {
      map[component.mesh_node_name] = component.fatigue_percentage;
    }
  }
  return map;
}
