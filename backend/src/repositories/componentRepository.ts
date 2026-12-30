import type { AircraftStatus } from './aircraftRepository.js';

export interface RepairComponentParams {
  componentId: number;
  mechanicId: number;
  notes: string | null;
  computeNextStatus: (percentages: number[]) => AircraftStatus;
}

export interface RepairComponentResult {
  component: {
    id: number;
    meshNodeName: string;
    fatiguePercentage: number;
    lastInspectionDate: Date;
  };
  aircraft: {
    id: number;
    status: AircraftStatus;
  };
  maintenanceAction: {
    id: number;
    fatigueBefore: number;
    performedAt: Date;
  };
}

/**
 * Contrato de reparación transaccional de componentes desacoplado de Prisma.
 */
export interface ComponentRepository {
  repairComponent(params: RepairComponentParams): Promise<RepairComponentResult>;
}
