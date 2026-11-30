import { Box, Typography } from '@mui/material';
import { useState } from 'react';
import { useWorkshopTowers } from '../../hooks/useTowers';
import { TowerChip } from './TowerChip';
import { TowerPicker } from './TowerPicker';

type OrderTowerControlProps = {
  serviceExternalId: string;
  vehicleLabel: string;
};

/** Tower of an open order, read from the live tower list so swaps from the list show up here too. */
export const OrderTowerControl = ({ serviceExternalId, vehicleLabel }: OrderTowerControlProps) => {
  const { towers, isLoading } = useWorkshopTowers();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const tower = towers.find((candidate) => candidate.service?.externalId === serviceExternalId) ?? null;
  if (isLoading) return null;

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
      <Typography component="span" sx={{ fontSize: 12, fontWeight: 600, color: 'text.secondary' }}>Torre</Typography>
      <TowerChip
        tower={tower}
        size="sm"
        ariaLabel={tower ? `Torre ${tower.name}, cambiar` : 'Asignar torre'}
        onClick={(event) => setAnchor(event.currentTarget)}
      />
      <TowerPicker
        anchorEl={anchor}
        onClose={() => setAnchor(null)}
        serviceExternalId={serviceExternalId}
        currentTowerId={tower?.externalId ?? null}
        vehicleLabel={vehicleLabel}
      />
    </Box>
  );
};
