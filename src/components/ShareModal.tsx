import { useState } from 'react';
import {
  Check,
  Copy,
  Globe,
  Lock,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import {
  ROLE_META,
  type CalendarMember,
  type CalendarWorkspace,
  type UserRole,
} from '../types/calendar';

interface ShareModalProps {
  isOpen: boolean;
  calendar: CalendarWorkspace | null;
  onClose: () => void;
  members: CalendarMember[];
  isOwner: boolean;
  onInviteMember: (email: string, displayName: string, role: UserRole, area: string) => Promise<void>;
  onUpdateMemberRole: (member: CalendarMember, role: UserRole, area: string) => Promise<void>;
  onRemoveMember: (member: CalendarMember) => Promise<void>;
  onToggleShareLink: (enabled: boolean) => Promise<void>;
}

const ASSIGNABLE_ROLES: UserRole[] = ['editor', 'contributor', 'commenter', 'viewer'];

export function ShareModal({
  isOpen,
  calendar,
  onClose,
  members,
  isOwner,
  onInviteMember,
  onUpdateMemberRole,
  onRemoveMember,
  onToggleShareLink,
}: ShareModalProps) {
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<UserRole>('contributor');
  const [area, setArea] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [copied, setCopied] = useState(false);

  if (!isOpen || !calendar) return null;

  const sectorOptions =
    calendar.sectors && calendar.sectors.length > 0 ? calendar.sectors : ['General'];
  const selectedArea = area && sectorOptions.includes(area) ? area : sectorOptions[0];
  const shareUrl = `${window.location.origin}${window.location.pathname}?shared=${encodeURIComponent(calendar.id)}`;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setErrorMsg('Ingresá un correo de Google válido.');
      return;
    }
    if (cleanEmail === calendar.ownerEmail.toLowerCase()) {
      setErrorMsg('Ese correo ya es el propietario del calendario.');
      return;
    }
    setSubmitting(true);
    setErrorMsg('');
    try {
      await onInviteMember(
        cleanEmail,
        displayName.trim() || cleanEmail.split('@')[0],
        role,
        selectedArea
      );
      setEmail('');
      setDisplayName('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo invitar al usuario.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 no-print">
      <div className="fixed inset-0 bg-slate-900/30 backdrop-blur-[1px]" onClick={onClose} />

      <div className="relative bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span
                className="w-3 h-3 rounded-sm shrink-0"
                style={{ backgroundColor: calendar.color }}
              />
              <h2 className="text-base font-semibold text-slate-900 truncate">
                Compartir «{calendar.name}»
              </h2>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Solo el propietario y las personas invitadas pueden ver este calendario.
            </p>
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
          {isOwner && (
            <form onSubmit={handleInvite} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="correo@gmail.com"
                  className="text-sm border border-slate-200 rounded-lg px-3 py-2 bg-white focus:border-indigo-500"
                />
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Nombre y apellido"
                  className="text-sm border border-slate-200 rounded-lg px-3 py-2 bg-white focus:border-indigo-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2.5">
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as UserRole)}
                  className="text-xs font-medium border border-slate-200 rounded-lg px-2.5 py-2 bg-white text-slate-800"
                >
                  {ASSIGNABLE_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_META[r].label}
                    </option>
                  ))}
                </select>

                <select
                  value={selectedArea}
                  onChange={(e) => setArea(e.target.value)}
                  className="text-xs font-medium border border-slate-200 rounded-lg px-2.5 py-2 bg-white text-slate-800"
                >
                  {sectorOptions.map((s) => (
                    <option key={s} value={s}>
                      Sector: {s}
                    </option>
                  ))}
                </select>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  Invitar
                </button>
              </div>

              {errorMsg && <p className="text-xs text-rose-700">{errorMsg}</p>}
            </form>
          )}

          {/* People with access */}
          <div>
            <h3 className="text-xs font-semibold text-slate-700 mb-2.5">
              Personas con acceso
            </h3>
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 flex items-center justify-between gap-3 bg-slate-50/70">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 truncate">
                    Propietario
                  </p>
                  <p className="text-xs text-slate-500 truncate">{calendar.ownerEmail}</p>
                </div>
                <span className="text-xs font-medium text-indigo-700 shrink-0">
                  Propietario
                </span>
              </div>

              {members.length === 0 ? (
                <div className="px-4 py-4 text-xs text-slate-400">
                  Todavía no compartiste este calendario con otras personas.
                </div>
              ) : (
                members.map((m) => (
                  <div
                    key={m.id}
                    className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-white"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">
                        {m.displayName}
                      </p>
                      <p className="text-xs text-slate-500 truncate">
                        {m.email} · {m.area}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {isOwner ? (
                        <>
                          <select
                            value={m.role}
                            onChange={(e) =>
                              onUpdateMemberRole(m, e.target.value as UserRole, m.area)
                            }
                            className="text-xs border border-slate-200 rounded-lg px-2 py-1 bg-white text-slate-800"
                          >
                            {ASSIGNABLE_ROLES.map((r) => (
                              <option key={r} value={r}>
                                {ROLE_META[r].label}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => onRemoveMember(m)}
                            title="Quitar acceso"
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md hover:bg-rose-50 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      ) : (
                        <span className="text-xs text-slate-600">
                          {ROLE_META[m.role]?.label || m.role}
                        </span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Read-only internal link */}
          <div className="pt-4 border-t border-slate-200 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div
                  className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                    calendar.shareLinkEnabled
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {calendar.shareLinkEnabled ? (
                    <Globe className="w-4 h-4" />
                  ) : (
                    <Lock className="w-4 h-4" />
                  )}
                </div>
                <div>
                  <p className="text-sm font-medium text-slate-900">
                    Enlace de solo lectura
                  </p>
                  <p className="text-xs text-slate-500">
                    {calendar.shareLinkEnabled
                      ? 'Cualquiera con este enlace puede ver los eventos en modo lectura.'
                      : 'Privado. Solo los usuarios invitados pueden ingresar.'}
                  </p>
                </div>
              </div>

              {isOwner && (
                <button
                  type="button"
                  role="switch"
                  aria-checked={calendar.shareLinkEnabled}
                  onClick={() => onToggleShareLink(!calendar.shareLinkEnabled)}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors ${
                    calendar.shareLinkEnabled ? 'bg-indigo-600' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform mt-0.5 ${
                      calendar.shareLinkEnabled ? 'translate-x-5.5' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              )}
            </div>

            {calendar.shareLinkEnabled && (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={shareUrl}
                  className="flex-1 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-600"
                />
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-700" />
                      Copiado
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copiar
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
