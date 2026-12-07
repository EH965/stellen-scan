import type { ReactNode } from 'react';

export default function AuthShell({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <div className="flex min-h-[calc(100vh-72px)] items-start justify-center bg-surface-muted px-4 py-16 sm:px-6">
      <div className="w-full max-w-md rounded-lg border border-line bg-surface-raised p-7 sm:p-9">
        <h1 className="text-2xl font-bold">{title}</h1>
        {subtitle && <p className="mt-2 text-ink-muted">{subtitle}</p>}
        <div className="mt-8">{children}</div>
      </div>
    </div>
  );
}
