import type { TowerColor } from '../types/serviceOrder.types';

/** Fixed palette so every tower reads well on screen; names come from the workshop. */
export const TOWER_COLORS: Record<TowerColor, { label: string; background: string; text: string }> = {
  GREEN: { label: 'Verde', background: '#1D8F62', text: '#FFFFFF' },
  RED: { label: 'Rojo', background: '#D2343C', text: '#FFFFFF' },
  BLUE: { label: 'Azul', background: '#2C6FCB', text: '#FFFFFF' },
  YELLOW: { label: 'Amarillo', background: '#F2B227', text: '#3D2800' },
  PURPLE: { label: 'Morado', background: '#6C56C9', text: '#FFFFFF' },
  GRAY: { label: 'Gris', background: '#6E7480', text: '#FFFFFF' },
};

export const TOWER_COLOR_KEYS = Object.keys(TOWER_COLORS) as TowerColor[];
