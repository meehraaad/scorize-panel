/** A labelled bar: a share of a track. */
export function Meter({
  share,
  tone,
  thick = false,
}: {
  share: number;
  tone: 'series-1' | 'series-2' | 'neutral';
  thick?: boolean;
}) {
  const fill =
    tone === 'series-1' ? 'bg-series-1' : tone === 'series-2' ? 'bg-series-2' : 'bg-neutral';
  return (
    <span
      aria-hidden="true"
      className={`flex min-w-0 flex-1 overflow-hidden rounded-full bg-track ${thick ? 'h-3.5' : 'h-2.5'}`}
    >
      <span
        className={`rounded-full ${fill}`}
        style={{ width: `${String(Math.round(Math.min(Math.max(share, 0), 1) * 100))}%` }}
      />
    </span>
  );
}
