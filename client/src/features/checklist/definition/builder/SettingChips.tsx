/** The new settings, one chip each, so a long list stays easy to read. */
export const SettingChips = ({ texts }: { texts: readonly string[] }) => (
  <span className="flex flex-wrap gap-1.5">
    {texts.map((text) => (
      <span key={text} className="line-clamp-2 max-w-full rounded-md border border-border bg-surface-hover/50 px-2 py-0.5 t-meta font-semibold text-text">{text}</span>
    ))}
  </span>
);
