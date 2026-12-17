import React, { createContext, useCallback, useContext, useState } from 'react';

interface ToastState {
  message: string;
  isError: boolean;
  visible: boolean;
}

interface ToastContextValue {
  showToast: (message: string, isError?: boolean) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<ToastState>({
    message: '',
    isError: false,
    visible: false,
  });

  const showToast = useCallback((message: string, isError = false) => {
    setToast({ message, isError, visible: true });
    window.setTimeout(() => {
      setToast((prev) => (prev.message === message ? { ...prev, visible: false } : prev));
    }, 3200);
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      {toast.visible && (
        <div className="fixed bottom-5 left-5 z-[100] flex items-center gap-2.5 px-4 py-2.5 rounded-lg bg-[#1c1e21] text-white shadow-lg text-xs font-medium">
          <span
            className={`w-2 h-2 rounded-full ${
              toast.isError ? 'bg-rose-400' : 'bg-emerald-400'
            }`}
          />
          <span>{toast.message}</span>
        </div>
      )}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within ToastProvider');
  }
  return ctx;
}
