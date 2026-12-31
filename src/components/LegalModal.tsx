import { X } from 'lucide-react';

export type LegalDocType = 'terms' | 'privacy' | null;

interface LegalModalProps {
  docType: LegalDocType;
  onClose: () => void;
}

export function LegalModal({ docType, onClose }: LegalModalProps) {
  if (!docType) return null;

  const isTerms = docType === 'terms';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 no-print">
      <div
        className="fixed inset-0 bg-slate-900/30 backdrop-blur-[1px]"
        onClick={onClose}
      />

      <div className="relative bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-slate-900">
            {isTerms ? 'Términos y condiciones' : 'Política de privacidad'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="p-1.5 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto thin-scroll space-y-4 text-sm text-slate-600 leading-relaxed">
          {isTerms ? (
            <>
              <p className="text-xs text-slate-400">
                Última actualización: diciembre de 2026 · Calendario Crux
              </p>
              <section className="space-y-1.5">
                <h3 className="font-semibold text-slate-900">1. Objeto del servicio</h3>
                <p>
                  Calendario Crux es una herramienta de organización y planificación colaborativa que permite a cada usuario crear calendarios privados y compartirlos de manera controlada mediante roles de acceso.
                </p>
              </section>
              <section className="space-y-1.5">
                <h3 className="font-semibold text-slate-900">2. Cuenta y permisos</h3>
                <p>
                  El acceso se realiza mediante inicio de sesión con Google. Cada propietario es responsable de gestionar las invitaciones, roles (Propietario, Administrador/Editor, Colaborador de Área, Comentarista y Lector) y la activación o desactivación de enlaces de solo lectura de sus calendarios.
                </p>
              </section>
              <section className="space-y-1.5">
                <h3 className="font-semibold text-slate-900">3. Contenido de los usuarios</h3>
                <p>
                  Los eventos, checklists, comentarios, sectores y configuraciones cargados en cada calendario pertenecen a su propietario o a la organización correspondiente. El usuario se compromete a no subir contenido ilícito ni compartir información sensible sin autorización.
                </p>
              </section>
              <section className="space-y-1.5">
                <h3 className="font-semibold text-slate-900">4. Disponibilidad y cambios</h3>
                <p>
                  El servicio se ofrece tal cual está disponible y puede recibir mejoras funcionales o actualizaciones de seguridad. Los administradores pueden exportar sus datos en formato CSV, ICS o PDF en cualquier momento.
                </p>
              </section>
            </>
          ) : (
            <>
              <p className="text-xs text-slate-400">
                Última actualización: diciembre de 2026 · Calendario Crux
              </p>
              <section className="space-y-1.5">
                <h3 className="font-semibold text-slate-900">1. Datos que recopilamos</h3>
                <p>
                  Al iniciar sesión con Google, solo utilizamos tu nombre visible, correo electrónico verificado e identificador de usuario (UID) para autenticarte y validar tus permisos dentro de los calendarios.
                </p>
              </section>
              <section className="space-y-1.5">
                <h3 className="font-semibold text-slate-900">2. Privacidad y aislamiento</h3>
                <p>
                  Cada calendario es privado por defecto. Únicamente su propietario y los correos electrónicos expresamente invitados pueden visualizar o editar su contenido. No vendemos, alquilamos ni cedemos tus datos personales a terceros.
                </p>
              </section>
              <section className="space-y-1.5">
                <h3 className="font-semibold text-slate-900">3. Almacenamiento seguro</h3>
                <p>
                  La información se almacena en Cloud Firestore con reglas de seguridad por rol y verificación de correo electrónico. Los enlaces de solo lectura son opcionales y pueden desactivarse en cualquier momento desde el panel «Compartir».
                </p>
              </section>
              <section className="space-y-1.5">
                <h3 className="font-semibold text-slate-900">4. Tus derechos</h3>
                <p>
                  Podés exportar tus eventos, modificar o eliminar tus calendarios y revocar permisos de colaboradores directamente desde la plataforma en cualquier momento.
                </p>
              </section>
            </>
          )}
        </div>

        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50/70 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors"
          >
            Entendido
          </button>
        </div>
      </div>
    </div>
  );
}
