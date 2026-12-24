import { Skeleton } from "@/components/ui/skeleton";

// 应用内页面切换时的加载骨架
export default function AppLoading() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-24 w-full" />
    </div>
  );
}
