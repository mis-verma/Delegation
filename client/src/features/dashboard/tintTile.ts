const TINT_TILE: Record<string, string> = {
  primary: 'bg-primary-600',
  coral: 'bg-coral-600',
  success: 'bg-success-strong',
  warning: 'bg-alert',
  danger: 'bg-alert',
};

export const tintTile = (iconTint?: string) => {
  const key = iconTint ? Object.keys(TINT_TILE).find((k) => iconTint.includes(k)) : undefined;
  return TINT_TILE[key ?? 'primary'];
};
