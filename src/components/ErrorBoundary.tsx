import { Component, type ComponentChildren } from 'preact';
import { recordError } from '../firebase/telemetry';

interface Props {
  moduleName: string;
  children: ComponentChildren;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'Falha inesperada no setor.',
    };
  }

  componentDidCatch(error: Error): void {
    recordError(`ErrorBoundary:${this.props.moduleName}`, error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="rounded-xl border border-red-600/40 bg-red-950/20 p-5 text-sm">
          <div className="font-mono text-xs uppercase tracking-wider text-red-400">
            Interrupção isolada de setor
          </div>
          <p className="mt-2 text-zinc-300">{this.state.message}</p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, message: '' })}
            className="mt-4 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-1.5 font-mono text-xs text-red-200 hover:bg-red-500/20"
          >
            Reiniciar Setor
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
