import * as THREE from "three";
import { COMPONENT_KEYS, type FatigueMap } from "../types/components";

export const THRESHOLD_WARN = 40;
export const THRESHOLD_ALERT = 75;

const COLOR_OK = new THREE.Color("#22c55e");
const COLOR_WARN = new THREE.Color("#f59e0b");
const COLOR_ALERT = new THREE.Color("#ef4444");

/** Verde 0-40, ámbar 40-75, rojo >= 75 (ver CLAUDE.md §9). */
export function fatigueToColor(percentage: number): THREE.Color {
  if (percentage >= THRESHOLD_ALERT) return COLOR_ALERT;
  if (percentage >= THRESHOLD_WARN) return COLOR_WARN;
  return COLOR_OK;
}

export function fatigueToCss(percentage: number): string {
  return `#${fatigueToColor(percentage).getHexString()}`;
}

/** Intensidad emisiva: 0 con fatiga 0 (se ve el modelo original) y sube con el desgaste. */
function fatigueToIntensity(percentage: number): number {
  if (percentage <= 0) return 0;
  return 0.25 + (Math.min(percentage, 100) / 100) * 0.55;
}

/**
 * Cada malla recibe sus PROPIOS materiales (clonados una sola vez), de modo que
 * colorear una pieza nunca afecta a otra aunque el modelo comparta materiales/texturas.
 */
function ensureOwnMaterials(mesh: THREE.Mesh): THREE.Material[] {
  if (!mesh.userData.ownMaterials) {
    mesh.material = Array.isArray(mesh.material)
      ? mesh.material.map((m) => m.clone())
      : mesh.material.clone();
    mesh.userData.ownMaterials = true;
  }
  return Array.isArray(mesh.material) ? mesh.material : [mesh.material];
}

/**
 * Aplica el mapa de calor como TINTE EMISIVO, conservando las texturas del modelo.
 * Recorre todos los hijos de cada pieza (un objeto con varios materiales se carga
 * como un grupo con un hijo por material).
 */
export function applyHeat(root: THREE.Object3D, fatigue: FatigueMap): void {
  for (const key of COMPONENT_KEYS) {
    const node = root.getObjectByName(key);
    if (!node) continue;

    const color = fatigueToColor(fatigue[key]);
    const intensity = fatigueToIntensity(fatigue[key]);

    node.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      for (const material of ensureOwnMaterials(child)) {
        if (material instanceof THREE.MeshStandardMaterial) {
          material.emissive.copy(color);
          material.emissiveIntensity = intensity;
        }
      }
    });
  }
}

/** Devuelve qué piezas del contrato existen en el modelo cargado. */
export function findContractNodes(root: THREE.Object3D): string[] {
  return COMPONENT_KEYS.filter((key) => root.getObjectByName(key) !== undefined);
}
