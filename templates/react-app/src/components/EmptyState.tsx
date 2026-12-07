import type { ReactNode } from "react";

/** A centred empty state: an icon, a title and what to do next. `fill` makes it a bordered card that fills its space. */
export function EmptyState({ icon, title, children, fill = false, testId }: {
  icon?: string;
  title: ReactNode;
  children?: ReactNode;
  fill?: boolean;
  testId?: string;
}) {
  return (
    <div className={`empty-state${fill ? " fill" : ""}`} data-testid={testId}>
      {icon && <span className="material-symbols-outlined empty-state-icon" aria-hidden>{icon}</span>}
      <span className="empty-state-title">{title}</span>
      {children && <div className="empty-state-body">{children}</div>}
    </div>
  );
}
