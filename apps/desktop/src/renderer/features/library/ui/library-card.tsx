import type { ReactNode } from "react";

export function LibraryCard({
  title,
  status,
  className,
  children,
}: {
  title: string;
  status?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={`library-detail-card ${className ?? ""}`}>
      <header>
        <h2>{title}</h2>
        {status !== undefined && <small>{status}</small>}
      </header>
      {children}
    </section>
  );
}
