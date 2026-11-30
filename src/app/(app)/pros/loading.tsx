import { DirectoryGridSkeleton } from "./_components/directory-grid-skeleton";

export default function Loading() {
  return (
    <div className="max-w-5xl mx-auto px-4 md:px-8 py-24">
      <DirectoryGridSkeleton />
      <p className="text-sm text-ash mt-6 text-center">loading directory...</p>
    </div>
  );
}
