import { TextField, Tooltip } from '@mui/material';
import { useEffect, useRef, useState } from 'react';
import { TOWER_COLORS } from '../../constants/towers';
import { useSnackbar } from '../../contexts/SnackbarContext';
import { useTowerMutations } from '../../hooks/useTowers';
import type { ServiceTower, WorkshopTower } from '../../types/serviceOrder.types';

type TowerAssignInputProps = {
  index: number;
  serviceExternalId: string;
  current: ServiceTower | null | undefined;
  towers: WorkshopTower[];
};

/** Always-editable tower of an in-progress order: type it, Enter (or leaving the field) saves it. */
export const TowerAssignInput = ({ index, serviceExternalId, current, towers }: TowerAssignInputProps) => {
  const { assign } = useTowerMutations();
  const { showSnackbar } = useSnackbar();
  const [value, setValue] = useState(current?.name ?? '');
  const [error, setError] = useState('');
  // Enter moves the focus, which blurs the field; this keeps that from saving twice.
  const committed = useRef(current?.name ?? '');
  useEffect(() => {
    setValue(current?.name ?? '');
    committed.current = current?.name ?? '';
  }, [current?.name]);

  const match = towers.find((tower) => tower.name.toUpperCase() === value.trim().toUpperCase());
  const palette = match ? TOWER_COLORS[match.color] : null;

  const focusNext = () => {
    const next = document.querySelector<HTMLInputElement>(`[data-tower-input="${index + 1}"]`);
    next?.focus();
    next?.select();
  };

  const commit = () => {
    const name = value.trim().toUpperCase();
    if (name === committed.current) return true;
    if (!name) {
      committed.current = '';
      setError('');
      assign.mutate({ serviceExternalId, towerExternalId: null });
      return true;
    }
    if (!match) {
      setError(`No existe la torre «${name}».`);
      return false;
    }
    setError('');
    committed.current = name;
    const holder = match.service && match.service.externalId !== serviceExternalId ? match.service : null;
    assign.mutate(
      { serviceExternalId, towerExternalId: match.externalId },
      {
        onSuccess: () => {
          if (holder) showSnackbar(`${match.name} la tenía ${holder.label} (${holder.folioNumber ?? holder.folioSeries}); se intercambiaron.`, 'info');
        },
        onError: () => { committed.current = current?.name ?? ''; },
      },
    );
    return true;
  };

  return (
    <Tooltip title={error} open={Boolean(error)} placement="right" arrow>
      <TextField
        size="small"
        value={value}
        placeholder="—"
        error={Boolean(error)}
        onChange={(event) => { setValue(event.target.value.toUpperCase()); setError(''); }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            if (commit()) focusNext();
          } else if (event.key === 'Escape') {
            setValue(committed.current);
            setError('');
          }
        }}
        onBlur={() => {
          if (commit()) return;
          // Leaving with an unknown tower keeps the previous one and says why.
          showSnackbar(`No existe la torre «${value.trim().toUpperCase()}»; se dejó la anterior.`, 'warning');
          setValue(committed.current);
          setError('');
        }}
        onFocus={(event) => event.target.select()}
        slotProps={{ htmlInput: { 'data-tower-input': index, 'aria-label': 'Torre', maxLength: 20, autoComplete: 'off', spellCheck: false } }}
        sx={{
          width: 64,
          '& .MuiInputBase-root': { bgcolor: palette?.background ?? '#fff', borderRadius: 1.5 },
          '& .MuiInputBase-input': { px: 1, py: 0.75, textAlign: 'center', fontWeight: 800, fontSize: 15, color: palette?.text ?? 'inherit' },
          '& .MuiOutlinedInput-notchedOutline': palette ? { borderColor: 'transparent' } : {},
        }}
      />
    </Tooltip>
  );
};
