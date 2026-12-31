import { useEffect, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import {
  CALENDAR_COLORS,
  COLOR_PALETTES,
  DEFAULT_NEW_EVENT_TYPES,
  DEFAULT_NEW_RESPONSIBLES,
  DEFAULT_NEW_SECTORS,
  MONTHS_ES,
  type CalendarWorkspace,
  type ColorKey,
  type EventTypeDef,
} from '../types/calendar';
import { sanitizeEventTypes, sanitizeStringList, slugifyTypeId } from '../lib/validation';

export interface CalendarFormValues {
  name: string;
  description: string;
  year: number;
  color: string;
  sectors: string[];
  responsibles: string[];
  eventTypes: EventTypeDef[];
  highSeasonMonths: number[];
}

interface CalendarModalProps {
  isOpen: boolean;
  calendar: CalendarWorkspace | null; // null = create new
  onClose: () => void;
  onSave: (calendarId: string | null, values: CalendarFormValues) => Promise<void>;
  onDelete?: (calendar: CalendarWorkspace) => Promise<void>;
}

const COLOR_KEYS = Object.keys(COLOR_PALETTES) as ColorKey[];

export function CalendarModal({
  isOpen,
  calendar,
  onClose,
  onSave,
  onDelete,
}: CalendarModalProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [year, setYear] = useState(2027);
  const [color, setColor] = useState(CALENDAR_COLORS[0]);
  const [sectors, setSectors] = useState<string[]>([]);
  const [newSector, setNewSector] = useState('');
  const [responsibles, setResponsibles] = useState<string[]>([]);
  const [newResponsible, setNewResponsible] = useState('');
  const [eventTypes, setEventTypes] = useState<EventTypeDef[]>([]);
  const [newTypeName, setNewTypeName] = useState('');
  const [newTypeColor, setNewTypeColor] = useState<ColorKey>('indigo');
  const [highSeasonMonths, setHighSeasonMonths] = useState<number[]>([]);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (calendar) {
      setName(calendar.name);
      setDescription(calendar.description || '');
      setYear(calendar.year || 2027);
      setColor(calendar.color || CALENDAR_COLORS[0]);
      setSectors(calendar.sectors || []);
      setResponsibles(calendar.responsibles || []);
      setEventTypes(
        calendar.eventTypes && calendar.eventTypes.length > 0
          ? calendar.eventTypes
          : DEFAULT_NEW_EVENT_TYPES
      );
      setHighSeasonMonths(calendar.highSeasonMonths || []);
    } else {
      setName('');
      setDescription('');
      setYear(2027);
      setColor(CALENDAR_COLORS[Math.floor(Math.random() * 6)]);
      setSectors([...DEFAULT_NEW_SECTORS]);
      setResponsibles([...DEFAULT_NEW_RESPONSIBLES]);
      setEventTypes(DEFAULT_NEW_EVENT_TYPES.map((t) => ({ ...t })));
      setHighSeasonMonths([]);
    }
    setNewSector('');
    setNewResponsible('');
    setNewTypeName('');
    setNewTypeColor('indigo');
    setConfirmDelete(false);
    setErrorMsg('');
  }, [isOpen, calendar]);

  if (!isOpen) return null;

  const handleAddSector = () => {
    const clean = newSector.trim();
    if (!clean) return;
    if (!sectors.includes(clean)) {
      setSectors((prev) => [...prev, clean].slice(0, 40));
    }
    setNewSector('');
  };

  const handleAddResponsible = () => {
    const clean = newResponsible.trim();
    if (!clean) return;
    if (!responsibles.includes(clean)) {
      setResponsibles((prev) => [...prev, clean].slice(0, 40));
    }
    setNewResponsible('');
  };

  const handleAddType = () => {
    const clean = newTypeName.trim();
    if (!clean || eventTypes.length >= 25) return;
    let id = slugifyTypeId(clean);
    if (eventTypes.some((t) => t.id === id)) {
      id = `${id}_${eventTypes.length}`;
    }
    setEventTypes((prev) => [...prev, { id, name: clean.slice(0, 60), colorKey: newTypeColor }]);
    setNewTypeName('');
  };

  const toggleHighSeason = (idx: number) => {
    setHighSeasonMonths((prev) =>
      prev.includes(idx) ? prev.filter((m) => m !== idx) : [...prev, idx].sort((a, b) => a - b)
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setErrorMsg('Escribí un nombre para el calendario.');
      return;
    }
    setSaving(true);
    setErrorMsg('');
    try {
      await onSave(calendar ? calendar.id : null, {
        name: name.trim().slice(0, 120),
        description: description.trim().slice(0, 400),
        year: Math.min(2035, Math.max(2024, Number(year) || 2027)),
        color,
        sectors: sanitizeStringList(sectors, 40, 60),
        responsibles: sanitizeStringList(responsibles, 40, 60),
        eventTypes: sanitizeEventTypes(eventTypes),
        highSeasonMonths: highSeasonMonths.slice(0, 12),
      });
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo guardar el calendario.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 no-print">
      <div className="fixed inset-0 bg-slate-900/30 backdrop-blur-[1px]" onClick={onClose} />

      <form
        onSubmit={handleSubmit}
        className="relative bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span
              className="w-3.5 h-3.5 rounded-md shrink-0"
              style={{ backgroundColor: color }}
            />
            <h2 className="text-base font-semibold text-slate-900">
              {calendar ? 'Configurar calendario' : 'Nuevo calendario'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="p-1.5 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto thin-scroll space-y-6">
          {errorMsg && (
            <div className="p-3 text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-lg">
              {errorMsg}
            </div>
          )}

          {/* Básico */}
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_110px] gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Nombre del calendario
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={120}
                placeholder="Ej: Proyectos, Equipo Comercial, Personal..."
                className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2 focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Año
              </label>
              <input
                type="number"
                min={2024}
                max={2035}
                value={year}
                onChange={(e) => setYear(Number(e.target.value))}
                className="w-full text-sm font-mono tabular-nums border border-slate-200 rounded-lg px-3 py-2 focus:border-indigo-500"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-600">
              Color del calendario
            </label>
            <div className="flex flex-wrap gap-2">
              {CALENDAR_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setColor(hex)}
                  aria-label={`Color ${hex}`}
                  className={`w-7 h-7 rounded-lg transition-all ${
                    color === hex
                      ? 'ring-2 ring-offset-2 ring-slate-900 scale-105'
                      : 'hover:scale-105 opacity-85 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Descripción (opcional)
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={400}
              placeholder="Breve detalle del objetivo de este calendario"
              className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2 focus:border-indigo-500"
            />
          </div>

          {/* Tipos de evento editables */}
          <div className="pt-4 border-t border-slate-100 space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Tipos de evento
              </h3>
              <p className="text-xs text-slate-500">
                Personalizá los nombres y colores de las etiquetas para filtrar y organizar tus eventos.
              </p>
            </div>

            <div className="space-y-2">
              {eventTypes.map((typeItem, idx) => {
                const pal = COLOR_PALETTES[typeItem.colorKey] || COLOR_PALETTES.indigo;
                return (
                  <div
                    key={typeItem.id}
                    className="flex flex-wrap sm:flex-nowrap items-center gap-2 bg-slate-50/80 border border-slate-200/80 rounded-lg p-2"
                  >
                    <span className={`w-3 h-3 rounded-sm shrink-0 ${pal.dot}`} />
                    <input
                      type="text"
                      value={typeItem.name}
                      onChange={(e) => {
                        const val = e.target.value;
                        setEventTypes((prev) =>
                          prev.map((t, i) => (i === idx ? { ...t, name: val } : t))
                        );
                      }}
                      maxLength={60}
                      className="flex-1 min-w-[140px] text-sm bg-white border border-slate-200 rounded-md px-2.5 py-1"
                    />
                    <select
                      value={typeItem.colorKey}
                      onChange={(e) => {
                        const val = e.target.value as ColorKey;
                        setEventTypes((prev) =>
                          prev.map((t, i) => (i === idx ? { ...t, colorKey: val } : t))
                        );
                      }}
                      className={`text-xs font-medium rounded-md px-2 py-1 border ${pal.bg} ${pal.text} ${pal.border}`}
                    >
                      {COLOR_KEYS.map((k) => (
                        <option key={k} value={k}>
                          {COLOR_PALETTES[k].label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={eventTypes.length <= 1}
                      onClick={() =>
                        setEventTypes((prev) => prev.filter((_, i) => i !== idx))
                      }
                      title="Quitar tipo"
                      className="p-1.5 text-slate-400 hover:text-rose-600 disabled:opacity-30 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
              <input
                type="text"
                value={newTypeName}
                onChange={(e) => setNewTypeName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddType();
                  }
                }}
                maxLength={60}
                placeholder="Nuevo tipo (ej: Reuniones, Bienestar...)"
                className="flex-1 min-w-[160px] text-xs border border-slate-200 rounded-lg px-3 py-2"
              />
              <select
                value={newTypeColor}
                onChange={(e) => setNewTypeColor(e.target.value as ColorKey)}
                className="text-xs border border-slate-200 rounded-lg px-2.5 py-2 bg-white"
              >
                {COLOR_KEYS.map((k) => (
                  <option key={k} value={k}>
                    {COLOR_PALETTES[k].label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleAddType}
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Agregar
              </button>
            </div>
          </div>

          {/* Sectores / Áreas */}
          <div className="pt-4 border-t border-slate-100 space-y-2.5">
            <h3 className="text-sm font-semibold text-slate-900">
              Sectores / Áreas
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {sectors.map((sec) => (
                <span
                  key={sec}
                  className="inline-flex items-center gap-1.5 text-xs bg-slate-100 text-slate-700 px-2.5 py-1 rounded-md"
                >
                  {sec}
                  <button
                    type="button"
                    onClick={() => setSectors((prev) => prev.filter((s) => s !== sec))}
                    className="text-slate-400 hover:text-rose-600"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newSector}
                onChange={(e) => setNewSector(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddSector();
                  }
                }}
                maxLength={60}
                placeholder="Agregar sector o área..."
                className="flex-1 text-xs border border-slate-200 rounded-lg px-3 py-2"
              />
              <button
                type="button"
                onClick={handleAddSector}
                className="px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
              >
                Agregar
              </button>
            </div>
          </div>

          {/* Responsables */}
          <div className="pt-4 border-t border-slate-100 space-y-2.5">
            <h3 className="text-sm font-semibold text-slate-900">
              Responsables
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {responsibles.map((resp) => (
                <span
                  key={resp}
                  className="inline-flex items-center gap-1.5 text-xs bg-slate-100 text-slate-700 px-2.5 py-1 rounded-md"
                >
                  {resp}
                  <button
                    type="button"
                    onClick={() =>
                      setResponsibles((prev) => prev.filter((r) => r !== resp))
                    }
                    className="text-slate-400 hover:text-rose-600"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newResponsible}
                onChange={(e) => setNewResponsible(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddResponsible();
                  }
                }}
                maxLength={60}
                placeholder="Agregar nombre o equipo responsable..."
                className="flex-1 text-xs border border-slate-200 rounded-lg px-3 py-2"
              />
              <button
                type="button"
                onClick={handleAddResponsible}
                className="px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
              >
                Agregar
              </button>
            </div>
          </div>

          {/* Meses de alta demanda */}
          <div className="pt-4 border-t border-slate-100 space-y-2">
            <h3 className="text-sm font-semibold text-slate-900">
              Meses de alta temporada (opcional)
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {MONTHS_ES.map((m, idx) => {
                const active = highSeasonMonths.includes(idx);
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => toggleHighSeason(idx)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors ${
                      active
                        ? 'bg-amber-50 text-amber-800 border-amber-300'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {m.slice(0, 3)}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3">
          <div>
            {calendar && onDelete && !confirmDelete && (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 rounded-lg transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Eliminar
              </button>
            )}
            {calendar && onDelete && confirmDelete && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await onDelete(calendar);
                    onClose();
                  }}
                  className="px-3 py-1.5 text-xs font-medium text-white bg-rose-600 hover:bg-rose-700 rounded-lg transition-colors"
                >
                  Confirmar borrado
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-2 py-1.5 text-xs text-slate-600 hover:text-slate-900"
                >
                  Cancelar
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-200/70 rounded-lg transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 rounded-lg transition-colors"
            >
              {saving ? 'Guardando...' : calendar ? 'Guardar cambios' : 'Crear calendario'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
