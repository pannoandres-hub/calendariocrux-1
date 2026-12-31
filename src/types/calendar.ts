export type ColorKey =
  | 'blue'
  | 'mint'
  | 'amber'
  | 'lavender'
  | 'coral'
  | 'rose'
  | 'teal'
  | 'indigo';

export type EventStatus =
  | 'pendiente'
  | 'en_preparacion'
  | 'confirmado'
  | 'realizado';

export type DateType = 'exact' | 'range' | 'week' | 'tbd';

export type UserRole =
  | 'owner'
  | 'editor'
  | 'contributor'
  | 'commenter'
  | 'viewer';

export type ViewMode = 'calendar' | 'board' | 'list';

export interface EventTypeDef {
  id: string;
  name: string;
  colorKey: ColorKey;
}

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
  assignee: string;
}

export interface CalendarEvent {
  id: string;
  title: string;
  category: string; // references EventTypeDef.id inside the parent calendar
  month: number; // 0 = Enero ... 11 = Diciembre
  dateType: DateType;
  startDate: string; // YYYY-MM-DD or ''
  endDate: string; // YYYY-MM-DD or ''
  dateLabel: string;
  status: EventStatus;
  presenter: string;
  mandatorySectors: string[];
  openToAllNote: boolean;
  location: string;
  duration: string;
  objectives: string;
  description: string;
  assignedTo: string;
  checklist: ChecklistItem[];
  reminders?: number[]; // days before event (e.g. [30, 15, 7, 3, 1])
  order: number;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export const DEFAULT_REMINDERS: number[] = [30, 15, 7, 3, 1];

export function formatReminderLabel(days: number): string {
  if (days === 0) return 'El mismo día';
  if (days === 1) return '1 día antes';
  if (days === 30) return '1 mes antes';
  return `${days} días antes`;
}

export function formatReminderShort(days: number): string {
  if (days === 0) return 'Hoy';
  if (days === 30) return '1m';
  return `${days}d`;
}

export interface EventComment {
  id: string;
  text: string;
  authorId: string;
  authorName: string;
  authorRole: UserRole;
  createdAt?: Date | string | { seconds: number; nanoseconds: number } | null;
}

export interface CalendarMember {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  area: string;
  invitedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CalendarWorkspace {
  id: string;
  name: string;
  description?: string;
  year: number;
  color: string;
  ownerId: string;
  ownerEmail: string;
  memberEmails: string[];
  shareLinkEnabled: boolean;
  seeded: boolean;
  sectors: string[];
  responsibles: string[];
  eventTypes: EventTypeDef[];
  highSeasonMonths: number[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ColorStyle {
  label: string;
  bg: string;
  hoverBg: string;
  text: string;
  border: string;
  swatch: string;
  dot: string;
}

export const COLOR_PALETTES: Record<ColorKey, ColorStyle> = {
  blue: {
    label: 'Azul',
    bg: 'bg-[#EEF5FF]',
    hoverBg: 'hover:bg-[#E0ECFF]',
    text: 'text-[#1D4ED8]',
    border: 'border-[#BFDBFE]',
    swatch: '#3B82F6',
    dot: 'bg-blue-500',
  },
  mint: {
    label: 'Menta',
    bg: 'bg-[#EAFBF3]',
    hoverBg: 'hover:bg-[#D5F6E7]',
    text: 'text-[#047857]',
    border: 'border-[#A7F3D0]',
    swatch: '#10B981',
    dot: 'bg-emerald-500',
  },
  amber: {
    label: 'Ámbar',
    bg: 'bg-[#FFF8E6]',
    hoverBg: 'hover:bg-[#FEEFC7]',
    text: 'text-[#B45309]',
    border: 'border-[#FDE68A]',
    swatch: '#F59E0B',
    dot: 'bg-amber-500',
  },
  lavender: {
    label: 'Lavanda',
    bg: 'bg-[#F4F0FF]',
    hoverBg: 'hover:bg-[#E9E0FF]',
    text: 'text-[#6D28D9]',
    border: 'border-[#DDD6FE]',
    swatch: '#8B5CF6',
    dot: 'bg-violet-500',
  },
  coral: {
    label: 'Coral',
    bg: 'bg-[#FFF1EC]',
    hoverBg: 'hover:bg-[#FFE1D6]',
    text: 'text-[#C2410C]',
    border: 'border-[#FED7AA]',
    swatch: '#F97316',
    dot: 'bg-orange-500',
  },
  rose: {
    label: 'Rosa',
    bg: 'bg-[#FFF0F5]',
    hoverBg: 'hover:bg-[#FFE0EB]',
    text: 'text-[#BE185D]',
    border: 'border-[#FBCFE8]',
    swatch: '#EC4899',
    dot: 'bg-pink-500',
  },
  teal: {
    label: 'Turquesa',
    bg: 'bg-[#ECFEFF]',
    hoverBg: 'hover:bg-[#CFFAFE]',
    text: 'text-[#0E7490]',
    border: 'border-[#A5F3FC]',
    swatch: '#06B6D4',
    dot: 'bg-cyan-500',
  },
  indigo: {
    label: 'Índigo',
    bg: 'bg-[#EEF2FF]',
    hoverBg: 'hover:bg-[#E0E7FF]',
    text: 'text-[#4338CA]',
    border: 'border-[#C7D2FE]',
    swatch: '#6366F1',
    dot: 'bg-indigo-500',
  },
};

export const CALENDAR_COLORS = [
  '#4F46E5', // Índigo Crux
  '#0EA5E9', // Celeste
  '#10B981', // Esmeralda
  '#F59E0B', // Ámbar
  '#F43F5E', // Coral Rosa
  '#8B5CF6', // Violeta
  '#06B6D4', // Turquesa
  '#334155', // Grafito
];

export const DEFAULT_CASASUR_EVENT_TYPES: EventTypeDef[] = [
  { id: 'capacitacion', name: 'Capacitaciones', colorKey: 'blue' },
  { id: 'bienestar', name: 'Bienestar', colorKey: 'mint' },
  { id: 'efemerides', name: 'Efemérides', colorKey: 'amber' },
  { id: 'liderazgo', name: 'Liderazgo y RRHH', colorKey: 'lavender' },
  { id: 'seguridad', name: 'Seguridad e Higiene', colorKey: 'coral' },
];

export const DEFAULT_NEW_EVENT_TYPES: EventTypeDef[] = [
  { id: 'reunion', name: 'Reunión', colorKey: 'indigo' },
  { id: 'tarea', name: 'Tarea / Proyecto', colorKey: 'blue' },
  { id: 'evento', name: 'Evento', colorKey: 'mint' },
  { id: 'importante', name: 'Fecha clave', colorKey: 'amber' },
  { id: 'personal', name: 'Personal', colorKey: 'rose' },
];

export const DEFAULT_CASASUR_SECTORS = [
  'Todo el personal',
  'Recepción',
  'Reservas',
  'Housekeeping',
  'Gastronomía',
  'Ventas',
  'Administración',
  'Gerentes',
  'Jefes y Supervisores',
  'Eventos',
  'RRHH',
];

export const DEFAULT_CASASUR_RESPONSIBLES = [
  'RRHH',
  'Andrés Panno',
  'Natalia Venutti',
  'Sofía Stavrou',
  'Recepción',
  'Reservas',
  'Housekeeping',
  'Gastronomía',
  'Ventas',
  'Administración',
  'Gerentes',
  'Jefes y Supervisores',
  'Eventos',
];

export const DEFAULT_NEW_SECTORS = ['General', 'Equipo', 'Personal'];
export const DEFAULT_NEW_RESPONSIBLES = ['Yo'];

export function getEventTypeInfo(
  eventTypes: EventTypeDef[] | undefined,
  categoryId: string
): { id: string; name: string; style: ColorStyle } {
  const list = eventTypes && eventTypes.length > 0 ? eventTypes : DEFAULT_CASASUR_EVENT_TYPES;
  const found = list.find((t) => t.id === categoryId);
  if (found) {
    return {
      id: found.id,
      name: found.name,
      style: COLOR_PALETTES[found.colorKey] || COLOR_PALETTES.indigo,
    };
  }
  const fallback = list[0];
  return {
    id: categoryId,
    name: categoryId,
    style: COLOR_PALETTES[fallback?.colorKey || 'indigo'] || COLOR_PALETTES.indigo,
  };
}

export const STATUS_META: Record<
  EventStatus,
  { label: string; dotColor: string; textColor: string; bg: string }
> = {
  pendiente: {
    label: 'Pendiente',
    dotColor: 'bg-slate-400',
    textColor: 'text-slate-700',
    bg: 'bg-slate-100',
  },
  en_preparacion: {
    label: 'En preparación',
    dotColor: 'bg-amber-500',
    textColor: 'text-amber-800',
    bg: 'bg-amber-50',
  },
  confirmado: {
    label: 'Confirmado',
    dotColor: 'bg-indigo-600',
    textColor: 'text-indigo-800',
    bg: 'bg-indigo-50',
  },
  realizado: {
    label: 'Realizado',
    dotColor: 'bg-emerald-600',
    textColor: 'text-emerald-800',
    bg: 'bg-emerald-50',
  },
};

export const ROLE_META: Record<
  UserRole,
  { label: string; description: string }
> = {
  owner: {
    label: 'Propietario',
    description: 'Control total; edita configuración, permisos y elimina el calendario.',
  },
  editor: {
    label: 'Administrador / Editor',
    description: 'Crea, edita, mueve y elimina cualquier evento, tarea y comentario.',
  },
  contributor: {
    label: 'Colaborador de Área',
    description: 'Edita eventos o tareas asignadas a su sector y agrega comentarios.',
  },
  commenter: {
    label: 'Comentarista',
    description: 'Visualiza todas las fichas y deja comentarios o sugerencias.',
  },
  viewer: {
    label: 'Lector',
    description: 'Solo lectura de fechas, detalles y checklists.',
  },
};

export const MONTHS_ES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
] as const;
