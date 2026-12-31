import { Plus, Settings2, Share2, X } from 'lucide-react';
import type { CalendarWorkspace } from '../types/calendar';

interface CalendarSidebarProps {
  ownedCalendars: CalendarWorkspace[];
  sharedCalendars: CalendarWorkspace[];
  activeCalendarId: string | null;
  onSelectCalendar: (id: string) => void;
  onCreateCalendar: () => void;
  onEditCalendar: (cal: CalendarWorkspace) => void;
  onShareCalendar: (cal: CalendarWorkspace) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function CalendarSidebar({
  ownedCalendars,
  sharedCalendars,
  activeCalendarId,
  onSelectCalendar,
  onCreateCalendar,
  onEditCalendar,
  onShareCalendar,
  mobileOpen,
  onCloseMobile,
}: CalendarSidebarProps) {
  const renderRow = (cal: CalendarWorkspace, isOwner: boolean) => {
    const active = cal.id === activeCalendarId;
    return (
      <div
        key={cal.id}
        className={`group flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg transition-colors cursor-pointer ${
          active
            ? 'bg-indigo-50/90 text-indigo-950 font-medium'
            : 'text-slate-700 hover:bg-slate-100/90'
        }`}
        onClick={() => {
          onSelectCalendar(cal.id);
          onCloseMobile();
        }}
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <span
            className="w-2.5 h-2.5 rounded-sm shrink-0"
            style={{ backgroundColor: cal.color || '#4F46E5' }}
          />
          <span className="text-sm truncate">{cal.name}</span>
        </div>

        <div
          className={`flex items-center gap-0.5 shrink-0 ${
            active ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
          } transition-opacity`}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => onShareCalendar(cal)}
            title="Compartir calendario"
            className="p-1 rounded text-slate-400 hover:text-indigo-700 hover:bg-white transition-colors"
          >
            <Share2 className="w-3.5 h-3.5" />
          </button>
          {isOwner && (
            <button
              type="button"
              onClick={() => onEditCalendar(cal)}
              title="Configurar sectores, responsables y tipos de evento"
              className="p-1 rounded text-slate-400 hover:text-slate-900 hover:bg-white transition-colors"
            >
              <Settings2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    );
  };

  const sidebarContent = (
    <div className="h-full flex flex-col p-4 space-y-6 bg-white border-r border-slate-200">
      <div className="flex items-center justify-between lg:hidden">
        <span className="text-sm font-semibold text-slate-900">Mis calendarios</span>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Cerrar menú"
          className="p-1.5 text-slate-400 hover:text-slate-900 rounded-lg"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <button
        type="button"
        onClick={() => {
          onCreateCalendar();
          onCloseMobile();
        }}
        className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition-colors shadow-sm"
      >
        <Plus className="w-4 h-4" />
        Nuevo calendario
      </button>

      <div className="flex-1 overflow-y-auto thin-scroll space-y-6">
        <div className="space-y-1">
          <p className="px-2.5 text-[11px] font-semibold tracking-wide text-slate-400 uppercase mb-2">
            Mis calendarios
          </p>
          {ownedCalendars.length === 0 ? (
            <p className="px-2.5 text-xs text-slate-400 leading-relaxed">
              Todavía no creaste calendarios propios.
            </p>
          ) : (
            ownedCalendars.map((cal) => renderRow(cal, true))
          )}
        </div>

        <div className="space-y-1">
          <p className="px-2.5 text-[11px] font-semibold tracking-wide text-slate-400 uppercase mb-2">
            Compartidos conmigo
          </p>
          {sharedCalendars.length === 0 ? (
            <p className="px-2.5 text-xs text-slate-400 leading-relaxed">
              Aquí aparecerán los calendarios que otros usuarios te compartan.
            </p>
          ) : (
            sharedCalendars.map((cal) => renderRow(cal, false))
          )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent left sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 no-print">
        <div className="sticky top-14 h-[calc(100vh-3.5rem)]">
          {sidebarContent}
        </div>
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-slate-900/30 backdrop-blur-[1px]"
            onClick={onCloseMobile}
          />
          <div className="relative w-72 max-w-[82vw] h-full shadow-2xl">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
}
