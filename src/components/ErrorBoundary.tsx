import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  override componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('RoadQuest ErrorBoundary:', error, info);
  }

  override render() {
    if (this.state.hasError) {
      let friendly = this.state.message;
      if (friendly.startsWith('{') && friendly.includes('operationType')) {
        friendly =
          'Could not access cloud trip data. Please check your Room Code, Trip PIN, or Google sign-in and try again.';
      }
      return (
        <div className="min-h-screen bg-[#F7F3EA] text-[#17253B] flex items-center justify-center p-6">
          <div className="w-full max-w-md rounded-3xl border border-[#DFD5C0] bg-[#FFFDF8] p-6 sm:p-8 shadow-sm text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h1 className="font-display text-2xl font-bold">
              Something Went Off-Route
            </h1>
            <p className="text-sm text-[#526075]">{friendly}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[44px] px-5 rounded-xl bg-[#17253B] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Reload RoadQuest</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
