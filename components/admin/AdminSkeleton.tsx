import type { ReactNode } from "react";

export function SkeletonBlock({ className }: { className: string }) {
  return <div className={`max-w-full rounded-md bg-black/10 ${className}`} />;
}

export function AdminSkeleton({
  label,
  children,
  className = "",
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <>
      <p role="status" className="sr-only">{label}</p>
      <div aria-hidden="true" className={`motion-safe:animate-pulse ${className}`}>
        {children}
      </div>
    </>
  );
}

export function TableSkeleton({
  label,
  columns,
  rows = 5,
  className,
}: {
  label: string;
  columns: number;
  rows?: number;
  className?: string;
}) {
  return (
    <AdminSkeleton label={label} className={className}>
      <div className="divide-y divide-black/5">
        {Array.from({ length: rows }, (_, row) => (
          <div key={row} className="grid items-center gap-3 py-4 sm:gap-5"
            style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
            {Array.from({ length: columns }, (_, column) => (
              <SkeletonBlock key={column} className={column === 0 ? "h-4 w-32" : "h-4 w-20"} />
            ))}
          </div>
        ))}
      </div>
    </AdminSkeleton>
  );
}
