export function SkeletonShell({
  overlay = false,
  variant = 'fullscreen',
}: {
  overlay?: boolean;
  variant?: 'fullscreen' | 'content' | 'public-content';
}): JSX.Element {
  const isContentOnly = variant === 'content' || variant === 'public-content';

  const containerClass =
    variant === 'content'
      ? 'fixed top-14 inset-x-0 bottom-0 z-40 bg-[#131313] text-[#e2e2e2] overflow-hidden'
      : variant === 'public-content'
        ? 'fixed top-16 inset-x-0 bottom-0 z-40 bg-[#131313] text-[#e2e2e2] overflow-hidden'
        : overlay
          ? 'fixed inset-0 z-[70] bg-[#131313] text-[#e2e2e2] overflow-hidden flex items-start justify-center'
          : 'min-h-screen bg-[#131313] text-[#e2e2e2] relative flex items-start justify-center';

  return (
    <div
      aria-label="Loading workspace"
      aria-busy="true"
      aria-hidden={overlay || undefined}
      className={containerClass}
    >
      <div className="ambient-glow" />
      {/* Content Skeleton Boxes (no navbar bar) */}
      <div
        className={
          isContentOnly
            ? 'relative z-10 max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-12 space-y-6'
            : 'relative z-10 w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-16 pb-12 space-y-6'
        }
      >
        <div className="h-12 w-full max-w-[760px] mx-auto rounded-xl bg-[#1c1b1b] border border-[#e2e2e2]/[0.06]" />
        <div className="h-72 w-full max-w-[760px] mx-auto rounded-2xl bg-[#1c1b1b] border border-[#e2e2e2]/[0.06]" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-[760px] mx-auto">
          <div className="h-16 rounded-xl bg-[#1c1b1b] border border-[#e2e2e2]/[0.06]" />
          <div className="h-16 rounded-xl bg-[#1c1b1b] border border-[#e2e2e2]/[0.06]" />
        </div>
      </div>
    </div>
  );
}
