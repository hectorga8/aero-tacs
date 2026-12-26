export interface AirBaseListItemRecord {
  id: number;
  name: string;
  icaoCode: string;
}

export interface AirBaseRecord extends AirBaseListItemRecord {
  latitude: number;
  longitude: number;
}

/**
 * Contrato de acceso al catálogo de bases aéreas.
 */
export interface AirBaseRepository {
  listAll(): Promise<AirBaseListItemRecord[]>;
  findById(id: number): Promise<AirBaseRecord | null>;
}
