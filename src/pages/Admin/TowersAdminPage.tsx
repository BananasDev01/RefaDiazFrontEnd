import AddIcon from '@mui/icons-material/Add';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import DragIndicatorIcon from '@mui/icons-material/DragIndicator';
import { Alert, Box, Button, ButtonBase, CircularProgress, IconButton, Paper, Stack, TextField, Tooltip, Typography } from '@mui/material';
import { useEffect, useMemo, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { v4 as uuidv4 } from 'uuid';
import PageHeader from '../../components/common/PageHeader';
import { TowerChip } from '../../components/towers/TowerChip';
import { TOWER_COLORS, TOWER_COLOR_KEYS } from '../../constants/towers';
import { useTowerMutations, useWorkshopTowers } from '../../hooks/useTowers';
import type { TowerColor, WorkshopTower } from '../../types/serviceOrder.types';

type DraftTower = { key: string; externalId: string | null; name: string; color: TowerColor; holder: string | null };

const toDraft = (towers: WorkshopTower[]): DraftTower[] => towers.map((tower) => ({
  key: tower.externalId,
  externalId: tower.externalId,
  name: tower.name,
  color: tower.color,
  holder: tower.service ? `${tower.service.label} (${tower.service.folioNumber ?? tower.service.folioSeries})` : null,
}));

const signature = (rows: DraftTower[]) => JSON.stringify(rows.map(({ externalId, name, color }) => ({ externalId, name: name.trim(), color })));

/** Names, colors and order of the workshop towers; any employee can manage them. */
export const TowersAdminPage = () => {
  const { towers, isLoading, isError } = useWorkshopTowers();
  const { replace } = useTowerMutations();
  const [draft, setDraft] = useState<DraftTower[]>([]);
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState<TowerColor>('GREEN');
  const [dragKey, setDragKey] = useState<string | null>(null);

  useEffect(() => { setDraft(toDraft(towers)); }, [towers]);

  const duplicates = useMemo(() => {
    const seen = new Map<string, number>();
    draft.forEach((row) => seen.set(row.name.trim(), (seen.get(row.name.trim()) ?? 0) + 1));
    return new Set([...seen].filter(([, count]) => count > 1).map(([name]) => name));
  }, [draft]);
  const invalid = draft.some((row) => !row.name.trim()) || duplicates.size > 0;
  const dirty = signature(draft) !== signature(toDraft(towers));

  const update = (key: string, patch: Partial<DraftTower>) =>
    setDraft((rows) => rows.map((row) => (row.key === key ? { ...row, ...patch } : row)));

  const add = () => {
    const name = newName.trim().toUpperCase();
    if (!name) return;
    setDraft((rows) => [...rows, { key: uuidv4(), externalId: null, name, color: newColor, holder: null }]);
    setNewName('');
  };

  const moveTo = (targetKey: string) => {
    if (!dragKey || dragKey === targetKey) return;
    setDraft((rows) => {
      const from = rows.findIndex((row) => row.key === dragKey);
      const to = rows.findIndex((row) => row.key === targetKey);
      if (from < 0 || to < 0) return rows;
      const next = [...rows];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
  };

  const save = () => replace.mutate(draft.map((row) => ({ externalId: row.externalId, name: row.name.trim(), color: row.color })));

  return (
    <Box sx={{ maxWidth: 820 }}>
      <Button component={RouterLink} to="/admin" startIcon={<ChevronLeftIcon />} sx={{ mb: 1, pl: 0.5 }}>Administración</Button>
      <PageHeader title="Torres" />
      <Typography sx={{ color: 'text.secondary', mb: 2 }}>
        Así se llaman y se ven las torres en el listado de órdenes en progreso. Arrastra para ordenarlas como están en el taller.
      </Typography>

      {isLoading && <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}><CircularProgress /></Box>}
      {isError && <Alert severity="error">No se pudieron cargar las torres.</Alert>}

      {!isLoading && !isError && (
        <Paper variant="outlined" sx={{ borderRadius: 3, overflow: 'hidden' }}>
          <Box role="list" aria-label="Torres">
            {draft.length === 0 && (
              <Typography sx={{ p: 3, textAlign: 'center', color: 'text.secondary' }}>Aún no hay torres. Agrega la primera abajo.</Typography>
            )}
            {draft.map((row, index) => {
              const repeated = duplicates.has(row.name.trim());
              return (
                <Box
                  key={row.key}
                  role="listitem"
                  draggable
                  onDragStart={() => setDragKey(row.key)}
                  onDragEnter={() => moveTo(row.key)}
                  onDragOver={(event) => event.preventDefault()}
                  onDragEnd={() => setDragKey(null)}
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: { xs: '24px 56px minmax(0, 1fr) 36px', sm: '24px 64px minmax(0, 160px) minmax(0, 1fr) 36px' },
                    alignItems: 'center',
                    columnGap: 1.5,
                    rowGap: 1,
                    px: 2,
                    py: 1.25,
                    borderBottom: 1,
                    borderColor: 'divider',
                    opacity: dragKey === row.key ? 0.5 : 1,
                  }}
                >
                  <Tooltip title="Arrastra para ordenar"><DragIndicatorIcon sx={{ color: 'text.disabled', cursor: 'grab' }} /></Tooltip>
                  <TowerChip tower={{ name: row.name.trim() || '—', color: row.color }} />
                  <Box>
                    <TextField
                      size="small"
                      fullWidth
                      value={row.name}
                      error={!row.name.trim() || repeated}
                      helperText={repeated ? 'Nombre repetido' : row.holder ? `Ocupada: ${row.holder}` : undefined}
                      onChange={(event) => update(row.key, { name: event.target.value.toUpperCase() })}
                      slotProps={{ htmlInput: { 'aria-label': `Nombre de la torre ${index + 1}`, maxLength: 20 } }}
                    />
                  </Box>
                  <Box role="radiogroup" aria-label={`Color de la torre ${row.name || index + 1}`} sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap', gridColumn: { xs: '2 / -1', sm: 'auto' } }}>
                    {TOWER_COLOR_KEYS.map((color) => (
                      <Tooltip key={color} title={TOWER_COLORS[color].label}>
                        <ButtonBase
                          role="radio"
                          aria-checked={row.color === color}
                          aria-label={TOWER_COLORS[color].label}
                          onClick={() => update(row.key, { color })}
                          sx={{ width: 26, height: 26, borderRadius: '50%', bgcolor: TOWER_COLORS[color].background, outline: row.color === color ? '2px solid #1C2230' : 'none', outlineOffset: 2 }}
                        />
                      </Tooltip>
                    ))}
                  </Box>
                  <Tooltip title={row.holder ? 'Quitar torre (el carro se queda sin torre)' : 'Quitar torre'}>
                    <IconButton aria-label={`Quitar torre ${row.name}`} onClick={() => setDraft((rows) => rows.filter((candidate) => candidate.key !== row.key))} sx={{ gridColumn: { xs: 4, sm: 'auto' }, gridRow: { xs: 1, sm: 'auto' } }}>
                      <DeleteOutlineIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                </Box>
              );
            })}
          </Box>

          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }} sx={{ p: 2, bgcolor: 'background.paper' }}>
            <TextField
              size="small"
              placeholder="Nueva torre, ej. 9V"
              value={newName}
              onChange={(event) => setNewName(event.target.value.toUpperCase())}
              onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); add(); } }}
              slotProps={{ htmlInput: { 'aria-label': 'Nombre de la nueva torre', maxLength: 20 } }}
              sx={{ width: { sm: 180 } }}
            />
            <Box role="radiogroup" aria-label="Color de la nueva torre" sx={{ display: 'flex', gap: 0.75 }}>
              {TOWER_COLOR_KEYS.map((color) => (
                <ButtonBase
                  key={color}
                  role="radio"
                  aria-checked={newColor === color}
                  aria-label={TOWER_COLORS[color].label}
                  onClick={() => setNewColor(color)}
                  sx={{ width: 26, height: 26, borderRadius: '50%', bgcolor: TOWER_COLORS[color].background, outline: newColor === color ? '2px solid #1C2230' : 'none', outlineOffset: 2 }}
                />
              ))}
            </Box>
            <Button startIcon={<AddIcon />} onClick={add} disabled={!newName.trim()}>Agregar torre</Button>
            <Box sx={{ flex: 1 }} />
            <Button variant="contained" disableElevation onClick={save} disabled={!dirty || invalid || replace.isPending}>
              {replace.isPending ? 'Guardando…' : 'Guardar'}
            </Button>
          </Stack>
        </Paper>
      )}
      <Typography sx={{ mt: 1.5, fontSize: 13, color: 'text.secondary' }}>
        Los cambios son para todo el equipo. Si quitas una torre ocupada, ese carro se queda sin torre.
      </Typography>
    </Box>
  );
};
