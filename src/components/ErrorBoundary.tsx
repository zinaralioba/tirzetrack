import React from 'react';
import { AlertTriangle, Download, RefreshCw } from 'lucide-react';
import { exportEmergencyRawBackup } from '../db/storage';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Erro inesperado ao exibir o aplicativo.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('TirzeTrack ErrorBoundary:', error, info);
  }

  private handleEmergencyBackup = async () => {
    try {
      await exportEmergencyRawBackup();
    } catch {
      alert('Não foi possível exportar a cópia de emergência neste momento.');
    }
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-dvh flex items-center justify-center bg-[#FDF7F9] dark:bg-[#130F12] p-6">
        <div className="editorial-card w-full max-w-md border-[#F5C6D5] dark:border-[#522739] p-6 shadow-xl space-y-4 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FDECF1] text-[#E5386B] dark:bg-[#351B25] dark:text-[#F45D86]">
            <AlertTriangle className="h-6 w-6" />
          </div>

          <div className="space-y-1">
            <h1 className="text-lg font-extrabold tracking-tight text-[#1A1518] dark:text-[#F8F3F5]">
              Algo deu errado no aplicativo
            </h1>
            <p className="text-xs leading-relaxed text-[#6C5D64] dark:text-[#B4A3AB]">
              Seus registros locais continuam protegidos. Você pode recarregar o app ou salvar uma
              cópia de emergência agora.
            </p>
          </div>

          {this.state.errorMessage && (
            <p className="rounded-2xl border border-[#F1E0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] px-3 py-2.5 text-[11px] font-mono text-[#6C5D64] dark:text-[#B4A3AB] break-words">
              {this.state.errorMessage}
            </p>
          )}

          <div className="flex flex-col gap-2 pt-1">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-[#E5386B] hover:bg-[#CF285A] px-4 py-3 text-sm font-semibold text-white shadow-xs transition-colors"
            >
              <RefreshCw className="h-4 w-4" />
              Recarregar aplicativo
            </button>
            <button
              type="button"
              onClick={this.handleEmergencyBackup}
              className="flex w-full items-center justify-center gap-2 rounded-full border border-[#F1E0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] px-4 py-2.5 text-xs font-semibold text-[#4A3B42] dark:text-[#E5D7DD] hover:bg-[#FDECF1] dark:hover:bg-[#351B25] transition-colors"
            >
              <Download className="h-4 w-4 text-[#E5386B] dark:text-[#F45D86]" />
              Exportar cópia de emergência
            </button>
          </div>
        </div>
      </div>
    );
  }
}
