import { Card } from "@/components/ui/Card";

function Placeholder({ className }: { className: string }) {
  return <div className={`max-w-full rounded-md bg-black/10 ${className}`} />;
}

export function DashboardSkeleton() {
  return (
    <>
      <p role="status" className="sr-only">Loading dashboard…</p>
      <div aria-hidden="true" className="motion-safe:animate-pulse">
        <div className="flex min-h-24 flex-wrap items-start justify-between gap-6 border-b border-black/5 bg-white px-8 py-6">
          <div className="min-w-0 space-y-2">
            <Placeholder className="h-6 w-32" />
            <Placeholder className="h-4 w-48 max-w-full" />
          </div>
          <Placeholder className="h-11 w-48 !rounded-full" />
        </div>

        <div className="flex flex-col gap-5 px-8 py-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((index) => (
              <Card key={index} className="flex flex-col gap-2">
                <Placeholder className="h-4 w-24" />
                <Placeholder className="h-8 w-12" />
                <Placeholder className="h-3 w-28" />
              </Card>
            ))}
          </div>

          <div className="grid gap-5 lg:grid-cols-[1.15fr_1fr]">
            <Card>
              <Placeholder className="mb-4 h-6 w-36" />
              <div className="divide-y divide-black/5">
                {[0, 1, 2, 3].map((index) => (
                  <div key={index} className="flex items-center gap-3 py-3">
                    <Placeholder className="size-9 shrink-0 !rounded-full" />
                    <div className="min-w-0 flex-1 space-y-2">
                      <Placeholder className="h-4 w-28 max-w-full" />
                      <Placeholder className="h-3 w-16 max-w-full" />
                    </div>
                    <Placeholder className="h-6 w-14 shrink-0" />
                  </div>
                ))}
              </div>
            </Card>

            <div className="flex flex-col gap-5">
              <Card>
                <Placeholder className="mb-4 h-6 w-36" />
                <Placeholder className="h-12 w-full !rounded-xl" />
              </Card>
              <Card>
                <Placeholder className="mb-4 h-6 w-36" />
                <Placeholder className="mb-3 h-[76px] w-full !rounded-xl" />
                <Placeholder className="h-[76px] w-full !rounded-xl" />
              </Card>
            </div>
          </div>

          <Card>
            <Placeholder className="mb-4 h-6 w-48 max-w-full" />
            <div className="flex h-[240px] items-end justify-around gap-2 border-b border-l border-black/10 px-4">
              {["h-1/4", "h-2/5", "h-1/3", "h-1/2", "h-2/5", "h-1/3"].map((height, index) => (
                <Placeholder key={index} className={`w-7 ${height}`} />
              ))}
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
