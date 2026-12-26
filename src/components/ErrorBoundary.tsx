import React, { Component, type ErrorInfo, type ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): State {
    let readable = 'Ocorreu um erro inesperado na interface.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string; operationType?: string };
      if (parsed && parsed.operationType && parsed.error) {
        readable = `Falha ao acessar os dados (${parsed.operationType}). Tente recarregar o aplicativo.`;
      }
    } catch {
      if (error.message && error.message.length < 180) {
        readable = error.message;
      }
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('ErrorBoundary capturou falha:', error, info);
  }

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#050507] text-[#F8FAFC] flex items-center justify-center p-6">
          <div className="w-full max-w-md rounded-2xl bg-[#0F0F14] border border-white/10 p-6 text-center space-y-4">
            <h2
              className="text-lg font-semibold text-white"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Algo saiu do esperado
            </h2>
            <p className="text-sm text-[#9CA3AF] leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#7C3AED] hover:bg-[#8B5CF6] text-white text-sm font-medium transition-colors"
            >
              <RefreshCw className="h-4 w-4" />
              Recarregar aplicativo
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
