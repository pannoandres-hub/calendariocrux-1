import { Component, type ReactNode } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'Ocurrió un error inesperado.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('App ErrorBoundary:', error);
  }

  render() {
    if (this.state.hasError) {
      let friendly = 'No se pudo completar la operación. Verificá tu conexión o tus permisos.';
      if (this.state.message.includes('Missing or insufficient permissions')) {
        friendly = 'No tenés permisos suficientes para realizar esta acción en el calendario.';
      } else if (this.state.message.includes('Quota exceeded')) {
        friendly = 'Se alcanzó el límite diario gratuito de la base de datos. Intentalo mañana.';
      }
      return (
        <div className="min-h-screen bg-[#F8F9FA] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-zinc-200 rounded-2xl p-8 text-center">
            <div className="w-11 h-11 rounded-full bg-rose-50 text-rose-700 flex items-center justify-center mx-auto mb-4">
              <AlertCircle className="w-5 h-5" />
            </div>
            <h2 className="text-lg font-semibold text-zinc-900 mb-2">Algo salió mal</h2>
            <p className="text-sm text-zinc-600 mb-6">{friendly}</p>
            <button
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-zinc-900 rounded-lg hover:bg-zinc-800 transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              Recargar aplicación
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
