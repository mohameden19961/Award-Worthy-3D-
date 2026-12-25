export interface Specimen {
  id: string;
  name: string;
  /** Real density in g/cm³. */
  density: number;
  color: string;
  metalness: number;
  roughness: number;
  clearcoat?: number;
  glass?: boolean;
  /** Real-world springiness of the material, as a coefficient of restitution. */
  bounce: number;
  grip: number;
}

/** Nine spheres of identical volume. Only the material, and so the mass, differs. */
export const SPECIMENS: Specimen[] = [
  { id: 'cork', name: 'Cork', density: 0.24, color: '#a98a6c', metalness: 0, roughness: 0.95, bounce: 0.6, grip: 0.8 },
  { id: 'ice', name: 'Ice', density: 0.92, color: '#bfe9ff', metalness: 0, roughness: 0.12, clearcoat: 1, glass: true, bounce: 0.35, grip: 0.03 },
  { id: 'rubber', name: 'Rubber', density: 1.1, color: '#4b3fc4', metalness: 0, roughness: 0.62, bounce: 0.88, grip: 1.1 },
  { id: 'glass', name: 'Glass', density: 2.5, color: '#e6ecff', metalness: 0, roughness: 0.02, clearcoat: 1, glass: true, bounce: 0.68, grip: 0.2 },
  { id: 'porcelain', name: 'Porcelain', density: 2.4, color: '#f1eff2', metalness: 0, roughness: 0.22, clearcoat: 1, bounce: 0.55, grip: 0.3 },
  { id: 'aluminium', name: 'Aluminium', density: 2.7, color: '#6fc6ea', metalness: 1, roughness: 0.34, bounce: 0.5, grip: 0.4 },
  { id: 'steel', name: 'Steel', density: 7.85, color: '#c9ccd8', metalness: 1, roughness: 0.08, bounce: 0.72, grip: 0.3 },
  { id: 'gold', name: 'Gold', density: 19.3, color: '#ffc163', metalness: 1, roughness: 0.16, bounce: 0.22, grip: 0.4 },
  { id: 'tungsten', name: 'Tungsten', density: 19.25, color: '#4a4c59', metalness: 1, roughness: 0.3, clearcoat: 0.4, bounce: 0.45, grip: 0.4 },
];
