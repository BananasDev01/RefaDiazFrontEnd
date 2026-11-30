import { Box, ButtonBase } from '@mui/material';
import type { MouseEvent } from 'react';
import { TOWER_COLORS } from '../../constants/towers';
import type { ServiceTower } from '../../types/serviceOrder.types';

type TowerChipProps = {
  tower: Pick<ServiceTower, 'name' | 'color'> | null | undefined;
  size?: 'sm' | 'md';
  onClick?: (event: MouseEvent<HTMLButtonElement>) => void;
  ariaLabel?: string;
  disabled?: boolean;
  dimmed?: boolean;
  selected?: boolean;
  fullWidth?: boolean;
};

/** Tower tag in its color; without a tower it becomes a dashed «Asignar». */
export const TowerChip = ({ tower, size = 'md', onClick, ariaLabel, disabled, dimmed, selected, fullWidth }: TowerChipProps) => {
  const palette = tower ? TOWER_COLORS[tower.color] : null;
  const sx = {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: size === 'md' ? 48 : 40,
    width: fullWidth ? '100%' : undefined,
    height: size === 'md' ? 32 : 28,
    px: 1,
    borderRadius: 1.5,
    fontSize: size === 'md' ? 15 : 13,
    fontWeight: tower ? 800 : 500,
    letterSpacing: '0.02em',
    whiteSpace: 'nowrap',
    bgcolor: palette?.background ?? 'transparent',
    color: palette?.text ?? 'text.secondary',
    border: palette ? 'none' : '1px dashed #B8C1CE',
    opacity: dimmed ? 0.5 : 1,
    outline: selected ? '2px solid #1C2230' : 'none',
    outlineOffset: 2,
    transition: 'opacity 120ms ease, transform 120ms ease',
  } as const;
  const label = tower?.name ?? 'Asignar';

  if (!onClick) return <Box component="span" sx={sx}>{label}</Box>;
  return (
    <ButtonBase
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel}
      sx={{ ...sx, '&:hover': { transform: 'translateY(-1px)' }, '&:focus-visible': { outline: '2px solid #2A4B8D', outlineOffset: 2 } }}
    >
      {label}
    </ButtonBase>
  );
};
