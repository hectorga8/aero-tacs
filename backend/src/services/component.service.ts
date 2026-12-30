import type { AircraftStatus } from '../repositories/aircraftRepository.js';
import type { ComponentRepository } from '../repositories/componentRepository.js';
import { computeAircraftStatus } from './fatigue/fatigueModel.js';

export interface RepairComponentResponse {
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

export interface ComponentService {
  repair(
    componentId: number,
    mechanicId: number,
    notes?: string
  ): Promise<RepairComponentResponse>;
}

export function createComponentService(deps: {
  componentRepository: ComponentRepository;
}): ComponentService {
  const { componentRepository } = deps;

  return {
    async repair(
      componentId: number,
      mechanicId: number,
      notes?: string
    ): Promise<RepairComponentResponse> {
      const normalizedNotes =
        notes !== undefined && notes.length > 0 ? notes : null;

      const result = await componentRepository.repairComponent({
        componentId,
        mechanicId,
        notes: normalizedNotes,
        computeNextStatus: computeAircraftStatus,
      });

      return {
        component: {
          id: result.component.id,
          mesh_node_name: result.component.meshNodeName,
          fatigue_percentage: result.component.fatiguePercentage,
          last_inspection_date: result.component.lastInspectionDate.toISOString(),
        },
        aircraft: {
          id: result.aircraft.id,
          status: result.aircraft.status,
        },
        maintenance_action: {
          id: result.maintenanceAction.id,
          fatigue_before: result.maintenanceAction.fatigueBefore,
          performed_at: result.maintenanceAction.performedAt.toISOString(),
        },
      };
    },
  };
}
