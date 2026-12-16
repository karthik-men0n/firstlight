import rawScenario from "@/data/sanibel.json";
import type { InvestigationScenario, Sector, Zone } from "./types";

/**
 * The bundled scenario is prepared by scripts/prepare_imagery.py from a NOAA
 * NGS Hurricane Ian GeoTIFF. Its findings and timings are a demonstration
 * profile, not live model output. See the README for the live integration path.
 */
export const scenario = rawScenario as unknown as InvestigationScenario;

export function getScenario(): InvestigationScenario {
  return scenario;
}

export function sectorMap(
  investigation: InvestigationScenario = scenario,
): Map<string, Sector> {
  return new Map(investigation.sectors.map((sector) => [sector.id, sector]));
}

export function zoneForSector(
  sectorId: string,
  investigation: InvestigationScenario = scenario,
): Zone | undefined {
  return investigation.zones.find(
    (zone) =>
      zone.sectorId === sectorId || zone.adjacentSectorId === sectorId,
  );
}
