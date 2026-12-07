// src/lib/roles.ts — Presentación visual de los roles reales del backend (cliente, operador, administrador)
import type { RolUsuario } from '@/types/api';

export const BADGE_ROL: Record<RolUsuario, 'default' | 'secondary' | 'purple'> = {
  administrador: 'default',
  operador: 'purple',
  cliente: 'secondary',
};
