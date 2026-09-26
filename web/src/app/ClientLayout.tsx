'use client';

import '@appmap/ui/styles.css';

export function ClientLayout({ children }: { children: React.ReactNode }) {
  return (
    <div 
      data-theme="dark" 
      data-am-root=""
      style={{
        fontFamily: 'Geist, "Helvetica Neue", system-ui, sans-serif',
        fontSize: '14px',
        lineHeight: '21px',
        color: '#e9ebe8',
        backgroundColor: '#0c0d0e',
        WebkitFontSmoothing: 'antialiased',
        MozOsxFontSmoothing: 'grayscale',
        colorScheme: 'dark',
        minHeight: '100vh',
      }}
    >
      {children}
    </div>
  );
}
