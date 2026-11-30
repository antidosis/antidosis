export function DirectoryGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div
      className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4"
      aria-hidden
      role="presentation"
    >
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="vessel flex flex-col gap-2.5 p-3 sm:p-4">
          <div className="flex items-center gap-2.5">
            <div className="h-10 w-10 shrink-0 animate-pulse rounded-full bg-raise" />
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="h-3 w-3/4 animate-pulse rounded bg-raise" />
              <div className="h-2.5 w-1/2 animate-pulse rounded bg-raise" />
            </div>
          </div>
          <div className="space-y-1.5">
            <div className="h-2.5 w-2/3 animate-pulse rounded bg-raise" />
            <div className="h-2.5 w-1/2 animate-pulse rounded bg-raise" />
          </div>
          <div className="mt-auto flex gap-1.5 pt-1">
            <div className="h-5 w-14 animate-pulse rounded bg-raise" />
            <div className="h-5 w-10 animate-pulse rounded bg-raise" />
          </div>
        </div>
      ))}
    </div>
  );
}
