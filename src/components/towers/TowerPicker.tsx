import { Box, Button, CircularProgress, Popover, Typography } from '@mui/material';
import { useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { useTowerMutations, useWorkshopTowers } from '../../hooks/useTowers';
import type { WorkshopTower } from '../../types/serviceOrder.types';
import { TowerChip } from './TowerChip';

type TowerPickerProps = {
  anchorEl: HTMLElement | null;
  onClose: () => void;
  serviceExternalId: string;
  currentTowerId: string | null;
  vehicleLabel: string;
};

const holderLabel = (tower: WorkshopTower) =>
  tower.service ? `${tower.service.label} (${tower.service.folioNumber ?? tower.service.folioSeries})` : '';

/** Picks the tower of an in-progress order; choosing an occupied one swaps both cars. */
export const TowerPicker = ({ anchorEl, onClose, serviceExternalId, currentTowerId, vehicleLabel }: TowerPickerProps) => {
  const open = Boolean(anchorEl);
  const { towers, isLoading, isError } = useWorkshopTowers(open);
  const { assign } = useTowerMutations();
  const [hint, setHint] = useState('');

  const choose = (towerExternalId: string | null) => {
    assign.mutate({ serviceExternalId, towerExternalId }, { onSuccess: onClose });
  };

  return (
    <Popover
      open={open}
      anchorEl={anchorEl}
      onClose={onClose}
      onClick={(event) => event.stopPropagation()}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
      transformOrigin={{ vertical: 'top', horizontal: 'left' }}
      slotProps={{ paper: { sx: { width: 320, maxWidth: 'calc(100vw - 32px)', mt: 0.75, p: 1.5, borderRadius: 2.5, boxShadow: '0 12px 32px rgba(28, 34, 48, 0.16)' } } }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1.25, gap: 1 }}>
        <Typography sx={{ fontWeight: 700, fontSize: 14, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>Torre de {vehicleLabel}</Typography>
        {currentTowerId && <Button size="small" color="inherit" onClick={() => choose(null)} disabled={assign.isPending}>Quitar</Button>}
      </Box>
      {isLoading && <Box sx={{ display: 'flex', justifyContent: 'center', py: 2 }}><CircularProgress size={22} /></Box>}
      {isError && <Typography sx={{ fontSize: 13, color: 'error.main' }}>No se pudieron cargar las torres.</Typography>}
      {!isLoading && !isError && towers.length === 0 && (
        <Typography sx={{ fontSize: 13, color: 'text.secondary', py: 1 }}>Aún no hay torres. Agrégalas en «Administrar torres».</Typography>
      )}
      <Box role="group" aria-label="Torres" sx={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 0.75 }}>
        {towers.map((tower) => {
          const occupiedByOther = Boolean(tower.service && tower.service.externalId !== serviceExternalId);
          const description = occupiedByOther ? `${tower.name} la tiene ${holderLabel(tower)}. Se intercambian.` : `${tower.name} está libre.`;
          return (
            <Box key={tower.externalId} sx={{ position: 'relative' }} onMouseEnter={() => setHint(description)} onFocus={() => setHint(description)}>
              <TowerChip
                tower={tower}
                size="sm"
                fullWidth
                dimmed={occupiedByOther}
                selected={tower.externalId === currentTowerId}
                disabled={assign.isPending}
                ariaLabel={`Torre ${tower.name}${occupiedByOther ? `, ocupada por ${holderLabel(tower)}` : ''}`}
                onClick={() => choose(tower.externalId)}
              />
              {occupiedByOther && <Box aria-hidden sx={{ position: 'absolute', top: -3, right: -3, width: 9, height: 9, borderRadius: '50%', bgcolor: '#4A505C', border: '2px solid #fff' }} />}
            </Box>
          );
        })}
      </Box>
      {towers.length > 0 && (
        <Typography sx={{ mt: 1, minHeight: 18, fontSize: 12, color: 'text.secondary' }}>
          {hint || 'Las atenuadas ya tienen carro; si eliges una, se intercambian.'}
        </Typography>
      )}
      <Box sx={{ mt: 1, pt: 1, borderTop: 1, borderColor: 'divider', textAlign: 'right' }}>
        <Button size="small" component={RouterLink} to="/admin/towers" onClick={onClose}>Administrar torres</Button>
      </Box>
    </Popover>
  );
};
