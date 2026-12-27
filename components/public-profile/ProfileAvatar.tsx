/** Profile photo, or the first letter of the name when there is none. */
export function ProfileAvatar({
  name,
  photoUrl,
  size = 'lg',
}: {
  name: string;
  photoUrl: string | null;
  size?: 'md' | 'lg';
}) {
  const box =
    size === 'lg' ? 'h-28 w-28 text-4xl sm:h-32 sm:w-32' : 'h-14 w-14 text-xl';
  if (photoUrl) {
    return (
      <img
        src={photoUrl}
        alt={`Foto de ${name}`}
        width={size === 'lg' ? 128 : 56}
        height={size === 'lg' ? 128 : 56}
        className={`${box} shrink-0 rounded-full object-cover ring-4 ring-white`}
      />
    );
  }
  return (
    <span
      aria-hidden
      className={`${box} flex shrink-0 items-center justify-center rounded-full bg-violet-100 dark:bg-violet-900/50 font-display font-bold text-violet-950 dark:text-violet-100 ring-4 ring-white`}
    >
      {name.trim().charAt(0).toUpperCase()}
    </span>
  );
}
