import { TextField, Tooltip } from '@mui/material';
import { useEffect, useState } from 'react';
import { TOWER_COLORS } from '../../constants/towers';
import { useTowerMutations } from '../../hooks/useTowers';
import type { ServiceTower, WorkshopTower } from '../../types/serviceOrder.types';

type TowerAssignInputProps = {
  index: number;
  serviceExternalId: string;
  current: ServiceTower | null | undefined;
  towers: WorkshopTower[];
};

/** Daily cut: type the tower, Enter saves and jumps to the next order. */
export const TowerAssignInput = ({ index, serviceExternalId, current, towers }: TowerAssignInputProps) => {
  const { assign } = useTowerMutations();
  const [value, setValue] = useState(current?.name ?? '');
  const [error, setError] = useState('');
  useEffect(() => { setValue(current?.name ?? ''); }, [current?.name]);

  const match = towers.find((tower) => tower.name.toUpperCase() === value.trim().toUpperCase());
  const palette = match ? TOWER_COLORS[match.color] : null;

  const focusNext = () => {
    const next = document.querySelector<HTMLInputElement>(`[data-tower-input="${index + 1}"]`);
    next?.focus();
    next?.select();
  };

  const commit = () => {
    const name = value.trim().toUpperCase();
    if (!name) {
      if (current) assign.mutate({ serviceExternalId, towerExternalId: null });
      focusNext();
      return;
    }
    if (!match) {
      setError(`No existe la torre «${name}».`);
      return;
    }
    setError('');
    if (match.externalId !== current?.externalId) assign.mutate({ serviceExternalId, towerExternalId: match.externalId });
    focusNext();
  };

  return (
    <Tooltip title={error} open={Boolean(error)} placement="right" arrow>
      <TextField
        size="small"
        value={value}
        error={Boolean(error)}
        onChange={(event) => { setValue(event.target.value.toUpperCase()); setError(''); }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            commit();
          }
        }}
        onFocus={(event) => event.target.select()}
        slotProps={{ htmlInput: { 'data-tower-input': index, 'aria-label': 'Torre', maxLength: 20, autoComplete: 'off', spellCheck: false } }}
        sx={{
          width: 64,
          '& .MuiInputBase-root': { bgcolor: palette?.background ?? '#fff', borderRadius: 1.5 },
          '& .MuiInputBase-input': { px: 1, py: 0.75, textAlign: 'center', fontWeight: 800, fontSize: 15, color: palette?.text ?? 'inherit' },
        }}
      />
    </Tooltip>
  );
};
