export default function AppLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading"
      className="space-y-6 animate-pulse"
    >
      <div className="space-y-3">
        <div className="h-3 w-28 rounded-full bg-surface-subtle" />
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-2 flex-1">
            <div className="h-8 w-52 rounded-xl bg-surface-subtle" />
            <div className="h-4 w-64 max-w-full rounded-full bg-surface-subtle" />
          </div>
          <div className="h-8 w-20 shrink-0 rounded-full bg-surface-subtle" />
        </div>
      </div>

      <div className="space-y-4">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="rounded-2xl border border-hairline bg-surface p-5 space-y-3"
          >
            <div className="flex items-center gap-2">
              <div className="h-5 w-20 rounded-full bg-surface-subtle" />
              <div className="h-4 w-16 rounded-full bg-surface-subtle" />
            </div>
            <div className="h-6 w-3/4 rounded-lg bg-surface-subtle" />
            <div className="space-y-2">
              <div className="h-4 w-full rounded-full bg-surface-subtle" />
              <div className="h-4 w-5/6 rounded-full bg-surface-subtle" />
            </div>
            <div className="flex items-center gap-2 pt-2">
              <div className="h-8 w-20 rounded-xl bg-surface-subtle" />
              <div className="h-8 w-20 rounded-xl bg-surface-subtle" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
