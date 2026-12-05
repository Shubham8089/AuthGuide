const bar = "animate-pulse rounded-md bg-muted";

/** Skeleton shared by guide routes while the guide loads. */
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading guide">
      <div aria-hidden className="fixed inset-x-0 top-0 z-50 h-0.5 origin-left animate-pulse bg-foreground/60" />
      <div className="mb-8 flex items-start gap-4">
        <div className={`${bar} size-[52px]`} />
        <div className="flex-1 space-y-2.5 pt-1"><div className={`${bar} h-6 w-48`} /><div className={`${bar} h-4 w-64 max-w-full`} /></div>
      </div>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-4">
          <div className={`${bar} h-48`} />
          <div className="flex gap-2"><div className={`${bar} h-10 w-32`} /><div className={`${bar} h-10 w-28`} /><div className={`${bar} h-10 w-36`} /></div>
          <div className={`${bar} h-24`} /><div className={`${bar} h-24`} />
        </div>
        <div className={`${bar} hidden h-40 lg:block`} />
      </div>
    </div>
  );
}
