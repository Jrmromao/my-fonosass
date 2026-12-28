/** Up to four sheets of a kit, fanned out. */
export function KitStack({ ids }: { ids: string[] }) {
  return (
    <span aria-hidden className="relative block h-[72px] w-24 shrink-0">
      {ids.slice(0, 4).map((id, i) => (
        // Plain <img>: the preview route serves a sized, private WebP.
        <img
          key={id}
          src={`/api/activities/${id}/preview?w=480`}
          alt=""
          loading="lazy"
          className="absolute top-0 h-[72px] w-[54px] rounded-md border border-neutral-200 bg-white object-cover shadow-sm dark:border-neutral-700 dark:bg-white"
          style={{ left: i * 14, zIndex: 4 - i }}
        />
      ))}
    </span>
  );
}
