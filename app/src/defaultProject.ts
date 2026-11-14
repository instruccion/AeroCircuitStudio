// DEMO — NO VALIDADO PARA MANTENIMIENTO. Maqueta de interfaz sin procedencia técnica verificada.

export interface DemoProjectConfig {
  id: string
  title: string
  aircraft: string
  system: string
  ata: string
  sheets: Array<{
    id: string
    name: string
    level: 1 | 2 | 3
    levelName: string
  }>
  activeSheetId: string
}

export const DEMO_PROJECT_CONFIG: DemoProjectConfig = {
  id: 'DEMO_SCHEMA',
  title: 'DEMO — NO VALIDADO PARA MANTENIMIENTO · Proyecto de muestra',
  aircraft: 'Sin definir',
  system: 'Sin definir',
  ata: 'Sin definir',
  sheets: [
    { id: 'sheet-1', name: 'Hoja 1 (Nivel 1)', level: 1, levelName: 'Nivel 1 – Diagrama de bloques' },
    { id: 'sheet-2', name: 'Hoja 2 (Nivel 2)', level: 2, levelName: 'Nivel 2 – Esquema simplificado' },
    { id: 'sheet-3', name: 'Hoja 3 (Nivel 3)', level: 3, levelName: 'Nivel 3 – Esquema del sistema' },
  ],
  activeSheetId: 'sheet-3',
}

export function buildDemoSheetGraph() {
  return { cells: [] }
}
