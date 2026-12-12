import { AdminSkeleton, SkeletonBlock } from "@/components/admin/AdminSkeleton";
import { Card } from "@/components/ui/Card";

export default function Loading() {
  return (
    <AdminSkeleton label="Loading section…">
      <div className="space-y-3 border-b border-black/5 bg-white px-5 py-6 sm:px-8">
        <SkeletonBlock className="h-6 w-36" />
        <SkeletonBlock className="h-4 w-56" />
      </div>
      <div className="px-4 py-6 sm:px-8">
        <Card className="space-y-5">
          <SkeletonBlock className="h-10 w-72" />
          <SkeletonBlock className="h-4 w-full" />
          <SkeletonBlock className="h-4 w-11/12" />
          <SkeletonBlock className="h-4 w-full" />
          <SkeletonBlock className="h-4 w-10/12" />
        </Card>
      </div>
    </AdminSkeleton>
  );
}
