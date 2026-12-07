import { CircleAlert, CircleCheck, Info, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';

const styles = {
  info: { box: 'border border-line bg-surface-muted', icon: Info, iconClass: 'text-ink-muted', title: 'text-ink' },
  warning: { box: 'bg-warning-soft', icon: TriangleAlert, iconClass: 'text-warning', title: 'text-ink' },
  danger: { box: 'bg-danger-soft', icon: CircleAlert, iconClass: 'text-danger', title: 'text-danger' },
  positive: { box: 'bg-positive-soft', icon: CircleCheck, iconClass: 'text-positive', title: 'text-ink' },
};

export default function Alert({ tone = 'info', title, children, action }: { tone?: keyof typeof styles; title: string; children?: ReactNode; action?: ReactNode }) {
  const s = styles[tone];
  return (
    <div className={`flex flex-col gap-4 rounded-lg p-5 sm:flex-row sm:items-start ${s.box}`} role={tone === 'danger' ? 'alert' : 'status'}>
      <s.icon className={`mt-0.5 h-5 w-5 flex-shrink-0 ${s.iconClass}`} aria-hidden="true" />
      <div className="flex-1">
        <p className={`font-bold ${s.title}`}>{title}</p>
        {children && <div className="mt-1 text-sm text-ink-muted">{children}</div>}
      </div>
      {action}
    </div>
  );
}
