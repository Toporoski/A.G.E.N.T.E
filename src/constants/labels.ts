import type { MembraneState, UserRole } from '../types';

export const TERMINAL_ACRONYM = 'A.G.E.N.T.E';
export const TERMINAL_MEANING =
  'Arquivo Geral de Expedições, Notificações e Táticas Especiais';

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Diretoria',
  master: 'Comando',
  player: 'Agente',
};

export const ROLE_SHORT_LABELS: Record<UserRole, string> = {
  admin: 'ADM',
  master: 'Mestre',
  player: 'Agente',
};

export const MEMBRANE_LABELS: Record<MembraneState, string> = {
  intact: 'Intacta',
  stable: 'Estável',
  damaged: 'Danificada',
  ruined: 'Arruinada',
  ruptured: 'Rompida',
};

export const MEMBRANE_STATES: MembraneState[] = [
  'intact',
  'stable',
  'damaged',
  'ruined',
  'ruptured',
];

export const SUBCATEGORY_LABELS: Record<string, string> = {
  combatant: 'Combatente',
  specialist: 'Especialista',
  occultist: 'Ocultista',
  survivor: 'Sobrevivente',
  origins: 'Origens',
  paranormal: 'Paranormal',
  general: 'Geral',
  rituals: 'Rituais',
  weapons: 'Armas',
  armor: 'Proteções',
  ammo: 'Munições',
  equipment: 'Equipamentos',
  modifications: 'Modificações',
  curses: 'Maldições',
  blood: 'Sangue',
  death: 'Morte',
  knowledge: 'Conhecimento',
  energy: 'Energia',
  fear: 'Medo',
  reality: 'Realidade',
};
