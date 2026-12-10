import { Component, type ReactNode } from "react";

interface Props {
  /** Se muestra si la carga del modelo falla (404, archivo corrupto, sin red...). */
  fallback: ReactNode;
  onError: (message: string) => void;
  children: ReactNode;
}

interface State {
  failed: boolean;
}

export default class ModelBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: unknown): void {
    const message = error instanceof Error ? error.message : String(error);
    this.props.onError(message);
  }

  render(): ReactNode {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
