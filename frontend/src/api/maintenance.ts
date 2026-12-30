import type { AircraftStatus } from '../types/aircraft';
import { apiRequest } from './client';

export interface RepairComponentResult {
  component: {
    id: number;
    mesh_node_name: string;
    fatigue_percentage: number;
    last_inspection_date: string;
  };
  aircraft: {
    id: number;
    status: AircraftStatus;
  };
  maintenance_action: {
    id: number;
    fatigue_before: number;
    performed_at: string;
  };
}

/**
 * Envía la certificación de reparación de una pieza al backend (solo rol MECHANIC).
 */
export async function repairComponent(
  componentId: number,
  notes?: string
): Promise<RepairComponentResult> {
  const trimmedNotes = notes?.trim();
  const body =
    trimmedNotes !== undefined && trimmedNotes.length > 0
      ? { notes: trimmedNotes }
      : {};

  return apiRequest<RepairComponentResult>(
    `/components/${componentId}/repair`,
    {
      method: 'PATCH',
      body,
    }
  );
}
