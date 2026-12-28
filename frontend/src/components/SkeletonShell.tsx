export function SkeletonShell({
  overlay = false,
  variant = 'fullscreen',
}: {
  overlay?: boolean;
  variant?: 'fullscreen' | 'content';
}): JSX.Element {
  const isContentOnly = variant === 'content';

  const containerClass = isContentOnly
    ? 'fixed top-14 inset-x-0 bottom-0 z-40 bg-[#131313] text-[#e2e2e2] overflow-hidden'
    : overlay
      ? 'fixed inset-0 z-[70] bg-[#131313] text-[#e2e2e2] overflow-hidden'
      : 'min-h-screen bg-[#131313] text-[#e2e2e2]';

  return (
    <div
      aria-label="Loading workspace"
      aria-busy="true"
      aria-hidden={overlay || undefined}
      className={containerClass}
    >
      {/* Top Bar Skeleton (only on fullscreen loading/public transitions) */}
      {!isContentOnly && (
        <div className="h-14 border-b border-[#e2e2e2]/[0.08] px-4 sm:px-6 lg:px-8 flex items-center justify-between max-w-[1280px] mx-auto">
          <div className="h-6 w-28 rounded-md bg-[#1c1b1b] border border-[#e2e2e2]/[0.06]" />
          <div className="hidden md:flex items-center gap-6">
            <div className="h-4 w-12 rounded bg-[#1c1b1b]" />
            <div className="h-4 w-14 rounded bg-[#1c1b1b]" />
            <div className="h-4 w-16 rounded bg-[#1c1b1b]" />
            <div className="h-4 w-20 rounded bg-[#1c1b1b]" />
          </div>
          <div className="h-7 w-24 rounded-lg bg-[#1c1b1b] border border-[#e2e2e2]/[0.06]" />
        </div>
      )}

      {/* Content Skeleton Boxes */}
      <div
        className={
          isContentOnly
            ? 'max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-12 space-y-6'
            : 'max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6'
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
