import AddIcon from '@mui/icons-material/Add';
import AssignmentOutlinedIcon from '@mui/icons-material/AssignmentOutlined';
import CalendarMonthOutlinedIcon from '@mui/icons-material/CalendarMonthOutlined';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import Inventory2OutlinedIcon from '@mui/icons-material/Inventory2Outlined';
import SearchIcon from '@mui/icons-material/Search';
import SwapVertIcon from '@mui/icons-material/SwapVert';
import CheckIcon from '@mui/icons-material/Check';
import {
  Alert,
  Box,
  Button,
  ButtonBase,
  CircularProgress,
  IconButton,
  InputAdornment,
  Popover,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { TowerChip } from '../../components/towers/TowerChip';
import { TowerPicker } from '../../components/towers/TowerPicker';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { useWorkshopTowers } from '../../hooks/useTowers';
import { useServiceOrders, useServiceOrderStatusCounts } from '../../hooks/useServiceOrders';
import type { ServiceOrder, ServiceOrderCategory, ServiceOrderSearchParams } from '../../types/serviceOrder.types';
import {
  daysSince,
  detectSearchField,
  folioLabel,
  formatMoney,
  formatShortDate,
  SEARCH_FIELD_LABELS,
  snapshotClientName,
  snapshotPhones,
  snapshotColor,
  snapshotPlate,
  snapshotVehicleHeadline,
} from './serviceOrderUtils';
import { TowerAssignInput } from './TowerAssignInput';
import { AgePill, CategoryIcon, PageCanvas, PageContainer, PlateBadge } from './ui';
import { cardSx, inputSx, tone } from './tokens';

const PAGE_SIZE = 20;
// Deleted orders never show here; old links to removed tabs land on «En progreso».
const tabs = [
  { status: 'IN_PROGRESS', label: 'En progreso', empty: 'No hay órdenes en progreso' },
  { status: 'COMPLETED', label: 'Completadas', empty: 'No hay órdenes completadas' },
] as const;
type ListStatus = (typeof tabs)[number]['status'];
const isStatus = (value: string | null): value is ListStatus => tabs.some((tab) => tab.status === value);
const categoryFilters: { value: ServiceOrderCategory | null; label: string }[] = [
  { value: null, label: 'Todas' },
  { value: 'VEHICLE', label: 'Vehículos' },
  { value: 'PART', label: 'Piezas' },
];
const isCategory = (value: string | null): value is ServiceOrderCategory => value === 'VEHICLE' || value === 'PART';
// The vehicle comes right after the folio: the shop finds orders by the car, not the client.
const columns = '100px minmax(0, 1.7fr) minmax(0, 1.1fr) 170px 120px 24px';
// In the workshop the tower goes first: cars and keys are found by it.
const TOWER_COLUMN = 84;
const formatDateTime = (value?: string | null) => (value
  ? new Date(value).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' })
  : '');

export const ServiceOrdersPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const statusParam = searchParams.get('status');
  // Deleted orders live in a separate, read-only archive view.
  const archived = statusParam === 'CANCELLED';
  const status: ListStatus | 'CANCELLED' = archived ? 'CANCELLED' : isStatus(statusParam) ? statusParam : 'IN_PROGRESS';
  const categoryParam = searchParams.get('category');
  const category = isCategory(categoryParam) ? categoryParam : undefined;
  const rawPage = Number(searchParams.get('page') ?? 0);
  const page = Number.isSafeInteger(rawPage) && rawPage >= 0 ? rawPage : 0;
  const query = searchParams.get('q') ?? '';
  const dateFrom = searchParams.get('from') ?? '';
  const dateTo = searchParams.get('to') ?? '';
  const invalidDates = Boolean(dateFrom && dateTo && dateTo < dateFrom);
  const debouncedQuery = useDebouncedValue(query.trim(), 400);
  const searchField = detectSearchField(debouncedQuery);
  const [dateAnchor, setDateAnchor] = useState<HTMLElement | null>(null);
  const returnUrl = `/service-orders${searchParams.toString() ? `?${searchParams.toString()}` : ''}`;

  const update = (changes: Record<string, string | null>, keepPage = false) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(changes).forEach(([key, value]) => { if (value) next.set(key, value); else next.delete(key); });
    if (!keepPage) next.delete('page');
    setSearchParams(next, { replace: true });
  };

  const filters = useMemo<ServiceOrderSearchParams>(() => {
    const base: ServiceOrderSearchParams = {
      status,
      category,
      limit: PAGE_SIZE,
      offset: page * PAGE_SIZE,
      dateFrom: dateFrom || undefined,
      dateTo: dateTo || undefined,
    };
    if (debouncedQuery) base[searchField] = debouncedQuery;
    return base;
  }, [category, dateFrom, dateTo, debouncedQuery, page, searchField, status]);

  const { data, isLoading, isFetching, isError, error, refetch } = useServiceOrders(filters, !invalidDates);
  const counts = useServiceOrderStatusCounts(undefined, category);
  const orders = data?.data ?? [];
  const total = data?.pagination.total ?? 0;
  // A search with no results may match a deleted folio; say so instead of «nothing found».
  const deletedMatches = useServiceOrders(
    { ...filters, status: 'CANCELLED', limit: 3, offset: 0 },
    !archived && !invalidDates && Boolean(debouncedQuery) && data?.pagination.total === 0,
  ).data;
  const hasFilters = Boolean(query || dateFrom || dateTo);
  const dateLabel = dateFrom || dateTo
    ? `${dateFrom ? formatShortDate(dateFrom) : 'Inicio'} – ${dateTo ? formatShortDate(dateTo) : 'hoy'}`
    : 'Cualquier fecha';
  const inWorkshop = status === 'IN_PROGRESS';
  const showTowers = inWorkshop && !archived;
  const [assignMode, setAssignMode] = useState(false);
  const [towerPicker, setTowerPicker] = useState<{ anchor: HTMLElement; order: ServiceOrder } | null>(null);
  const { towers } = useWorkshopTowers(showTowers && assignMode);
  const rowGrid = showTowers ? `${TOWER_COLUMN}px minmax(0, 1fr)` : '1fr';

  return (
    <PageCanvas>
      <PageContainer sx={{ pt: 3.5, pb: 6, display: 'flex', flexDirection: 'column', gap: 2.25 }}>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 2 }}>
          {archived && (
            <Button startIcon={<ChevronLeftIcon />} onClick={() => update({ status: null })} sx={{ fontWeight: 500, pl: 0.5 }}>Órdenes</Button>
          )}
          <Typography component="h1" sx={{ fontSize: 26, fontWeight: 700, color: tone.ink, flex: 1 }}>{archived ? 'Órdenes eliminadas' : 'Órdenes de servicio'}</Typography>
          {!archived && <Button
            component={Link}
            to={`/service-orders/new?returnTo=${encodeURIComponent(returnUrl)}`}
            variant="contained"
            disableElevation
            startIcon={<AddIcon />}
            sx={{ height: 44, px: 2.5, borderRadius: 2.5, whiteSpace: 'nowrap' }}
          >
            Nueva orden
          </Button>}
        </Box>
        {archived && (
          <Typography sx={{ color: tone.faint, mt: -1 }}>Solo consulta. Abre una orden para ver su detalle o restaurarla.</Typography>
        )}

        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5, alignItems: 'center' }}>
          {!archived && <Box role="tablist" aria-label="Estado de las órdenes" sx={[cardSx, { display: 'flex', p: 0.5, gap: 0.25, borderRadius: 2.5 }]}>
            {tabs.map((tab) => {
              const selected = tab.status === status;
              return (
                <ButtonBase
                  key={tab.status}
                  role="tab"
                  aria-selected={selected}
                  onClick={() => update({ status: tab.status })}
                  sx={{ height: 36, px: 1.75, gap: 1, borderRadius: 1.75, fontSize: 14, fontWeight: 500, bgcolor: selected ? tone.primary : 'transparent', color: selected ? '#FFFFFF' : tone.muted, '&:focus-visible': { outline: `2px solid ${tone.primary}`, outlineOffset: 1 } }}
                >
                  {tab.label}
                  <Box component="span" sx={{ minWidth: 22, px: 0.75, borderRadius: 999, fontSize: 12, fontWeight: 700, bgcolor: selected ? 'rgba(255,255,255,0.22)' : tone.ground, color: selected ? '#FFFFFF' : tone.muted }}>
                    {counts[tab.status] ?? '…'}
                  </Box>
                </ButtonBase>
              );
            })}
          </Box>}
          <Box role="group" aria-label="Tipo de orden" sx={[cardSx, { display: 'flex', p: 0.5, gap: 0.25, borderRadius: 2.5 }]}>
            {categoryFilters.map((filter) => {
              const selected = (filter.value ?? undefined) === category;
              return (
                <ButtonBase
                  key={filter.label}
                  aria-pressed={selected}
                  onClick={() => update({ category: filter.value })}
                  sx={{ height: 36, px: 1.5, gap: 0.75, borderRadius: 1.75, fontSize: 14, fontWeight: 500, bgcolor: selected ? tone.primaryTint : 'transparent', color: selected ? tone.primaryDark : tone.muted, '&:focus-visible': { outline: `2px solid ${tone.primary}`, outlineOffset: 1 } }}
                >
                  {filter.value && <CategoryIcon category={filter.value} />}
                  {filter.label}
                </ButtonBase>
              );
            })}
          </Box>
          <TextField
            value={query}
            onChange={(event) => update({ q: event.target.value })}
            placeholder="Folio, cliente, celular, vehículo, placas, serie o torre"
            slotProps={{
              htmlInput: { 'aria-label': 'Buscar órdenes' },
              input: {
                startAdornment: <InputAdornment position="start"><SearchIcon sx={{ color: tone.faint }} /></InputAdornment>,
                endAdornment: (
                  <InputAdornment position="end">
                    {isFetching && !isLoading ? <CircularProgress size={18} /> : debouncedQuery && searchField !== 'q' && (
                      <Box component="span" sx={{ px: 1, py: 0.25, borderRadius: 999, bgcolor: tone.primaryTint, color: tone.primaryDark, fontSize: 12, fontWeight: 500, whiteSpace: 'nowrap' }}>
                        Por {SEARCH_FIELD_LABELS[searchField]}
                      </Box>
                    )}
                  </InputAdornment>
                ),
              },
            }}
            sx={[inputSx, { flex: '1 1 360px', '& .MuiOutlinedInput-root': { height: 44, borderRadius: 2.5 } }]}
          />
          <Button
            variant="outlined"
            color="inherit"
            startIcon={<CalendarMonthOutlinedIcon />}
            onClick={(event) => setDateAnchor(event.currentTarget)}
            aria-haspopup="dialog"
            sx={{ height: 44, borderRadius: 2.5, borderColor: invalidDates ? 'error.main' : tone.borderStrong, bgcolor: tone.card, fontWeight: 500, color: invalidDates ? 'error.main' : tone.text }}
          >
            {dateLabel}
          </Button>
          {hasFilters && <Button onClick={() => setSearchParams(category ? { status, category } : { status }, { replace: true })}>Limpiar</Button>}
          {showTowers && (
            <Button
              variant={assignMode ? 'contained' : 'outlined'}
              disableElevation
              startIcon={assignMode ? <CheckIcon /> : <SwapVertIcon />}
              onClick={() => setAssignMode((value) => !value)}
              sx={{ ml: 'auto', height: 44, borderRadius: 2.5, fontWeight: 600, whiteSpace: 'nowrap' }}
            >
              {assignMode ? 'Listo' : 'Asignar torres'}
            </Button>
          )}
          {!archived && (
            <Button startIcon={<Inventory2OutlinedIcon />} onClick={() => update({ status: 'CANCELLED' })} sx={{ ml: showTowers ? 0 : 'auto', color: tone.faint, fontWeight: 500 }}>
              Ver eliminadas
            </Button>
          )}
        </Box>

        {!archived && deletedMatches && deletedMatches.pagination.total > 0 && (
          <Alert
            severity="info"
            action={<Button color="inherit" onClick={() => update({ status: 'CANCELLED' })}>Ver eliminadas</Button>}
          >
            {deletedMatches.pagination.total === 1
              ? `El folio ${folioLabel(deletedMatches.data[0])} coincide, pero fue eliminado${deletedMatches.data[0].cancelledAt ? ` (${formatDateTime(deletedMatches.data[0].cancelledAt)})` : ''}.`
              : `${deletedMatches.pagination.total} órdenes eliminadas coinciden con la búsqueda (folios ${deletedMatches.data.map(folioLabel).join(', ')}${deletedMatches.pagination.total > deletedMatches.data.length ? '…' : ''}).`}
          </Alert>
        )}

        <Popover open={Boolean(dateAnchor)} anchorEl={dateAnchor} onClose={() => setDateAnchor(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}>
          <Stack spacing={1.5} sx={{ p: 2, width: 280 }}>
            <Typography sx={{ fontWeight: 700 }}>Fecha de ingreso</Typography>
            <TextField type="date" size="small" label="Desde" value={dateFrom} onChange={(event) => update({ from: event.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
            <TextField type="date" size="small" label="Hasta" value={dateTo} onChange={(event) => update({ to: event.target.value })} slotProps={{ inputLabel: { shrink: true } }} error={invalidDates} helperText={invalidDates ? 'Debe ser posterior a «Desde».' : undefined} />
            <Stack direction="row" justifyContent="space-between">
              <Button onClick={() => update({ from: null, to: null })}>Cualquier fecha</Button>
              <Button variant="contained" disableElevation onClick={() => setDateAnchor(null)}>Listo</Button>
            </Stack>
          </Stack>
        </Popover>

        {invalidDates ? <Alert severity="warning">La fecha final debe ser posterior a la inicial.</Alert> : isError ? (
          <Alert severity="error" action={<Button color="inherit" onClick={() => void refetch()}>Reintentar</Button>}>
            {error instanceof Error ? error.message : 'No fue posible cargar las órdenes.'}
          </Alert>
        ) : (
          <Box sx={[cardSx, { overflowX: 'auto' }]}>
            <Box sx={{ minWidth: 900 }} aria-busy={isFetching}>
              {assignMode && showTowers && (
                <Typography sx={{ px: 2.5, py: 1, bgcolor: tone.primaryTint, color: tone.primaryDark, fontSize: 13, borderBottom: 1, borderColor: tone.border }}>
                  Escribe la torre y Enter para bajar a la siguiente. Se guarda al momento; si la torre ya la tiene otro carro, se intercambian.
                </Typography>
              )}
              <Box sx={{ display: 'grid', gridTemplateColumns: rowGrid, bgcolor: tone.subtle, borderBottom: 1, borderColor: tone.border, fontSize: 12, fontWeight: 700, color: tone.muted, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              {showTowers && <Box component="span" sx={{ pl: 2.5, py: 1.5 }}>Torre</Box>}
              <Box sx={{ display: 'grid', gridTemplateColumns: columns, gap: 2, px: 2.5, py: 1.5 }}>
                <span>Folio</span><span>Vehículo o pieza y motivo</span><span>Cliente</span><span>{archived ? 'Eliminada' : inWorkshop ? 'Abierta' : 'Ingreso'}</span><Box component="span" sx={{ textAlign: 'right' }}>Total</Box><span />
              </Box>
              </Box>
              {isLoading ? (
                <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}><CircularProgress /></Box>
              ) : orders.length === 0 ? (
                <Stack alignItems="center" spacing={1} sx={{ py: 8, px: 2, textAlign: 'center' }}>
                  <AssignmentOutlinedIcon sx={{ fontSize: 44, color: tone.borderStrong }} />
                  <Typography sx={{ fontSize: 18, fontWeight: 700, color: tone.ink }}>
                    {hasFilters ? 'No encontramos coincidencias' : archived ? 'No hay órdenes eliminadas' : tabs.find((tab) => tab.status === status)?.empty}
                  </Typography>
                  <Typography sx={{ color: tone.faint }}>{hasFilters ? 'Revisa lo que escribiste o limpia los filtros.' : 'Las órdenes aparecerán aquí al registrarlas.'}</Typography>
                </Stack>
              ) : orders.map((order, index) => {
                const days = daysSince(order.serviceDate);
                const { headline, detail } = snapshotVehicleHeadline(order);
                return (
                  <Box key={order.externalId} sx={{ display: 'grid', gridTemplateColumns: rowGrid, alignItems: 'center', borderBottom: 1, borderColor: tone.divider }}>
                  {showTowers && (
                    <Box sx={{ pl: 2.5, py: 1 }}>
                      {assignMode ? (
                        <TowerAssignInput index={index} serviceExternalId={order.externalId} current={order.tower} towers={towers} />
                      ) : (
                        <TowerChip
                          tower={order.tower}
                          ariaLabel={order.tower ? `Torre ${order.tower.name}, cambiar` : 'Asignar torre'}
                          onClick={(event) => setTowerPicker({ anchor: event.currentTarget, order })}
                        />
                      )}
                    </Box>
                  )}
                  <Box
                    component={Link}
                    to={`/service-orders/${order.externalId}?returnTo=${encodeURIComponent(returnUrl)}`}
                    sx={{ display: 'grid', gridTemplateColumns: columns, gap: 2, px: 2.5, py: 1.75, alignItems: 'center', textDecoration: 'none', color: tone.text, opacity: isFetching && !isLoading ? 0.6 : 1, '&:hover': { bgcolor: '#F8FAFC' }, '&:focus-visible': { outline: `2px solid ${tone.primary}`, outlineOffset: -2 } }}
                  >
                    <Box component="span" sx={{ fontWeight: 700, color: tone.primary, fontVariantNumeric: 'tabular-nums' }}>{folioLabel(order)}</Box>
                    <Box component="span" sx={{ minWidth: 0 }}>
                      <Box component="span" sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', columnGap: 1, rowGap: 0.25, minWidth: 0 }}>
                        <CategoryIcon category={order.category} />
                        <Box component="span" title={headline} sx={{ fontSize: 16, fontWeight: 700, color: order.category === 'PART' ? tone.partInk : tone.primary, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>{headline}</Box>
                        {detail && <Box component="span" sx={{ color: tone.muted, fontSize: 13 }}>{detail}</Box>}
                        {snapshotColor(order) && <Box component="span" sx={{ color: tone.muted, fontSize: 13 }}>· {snapshotColor(order)}</Box>}
                        <PlateBadge plate={snapshotPlate(order)} size="sm" />
                      </Box>
                      <Box component="span" sx={{ display: 'block', color: tone.faint, fontSize: 13, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {order.reportedFailureSummary?.trim() || 'Sin motivo registrado'}
                      </Box>
                    </Box>
                    <Box component="span" sx={{ minWidth: 0 }}>
                      <Box component="span" sx={{ display: 'block', fontWeight: 500, color: tone.text, fontSize: 14 }}>{snapshotClientName(order)}</Box>
                      <Box component="span" sx={{ display: 'block', color: tone.faint, fontSize: 12 }}>{snapshotPhones(order)}</Box>
                    </Box>
                    {archived ? (
                      <Box component="span" sx={{ minWidth: 0, fontSize: 12, color: tone.faint }}>
                        <Box component="span" sx={{ display: 'block', color: tone.text }}>{formatDateTime(order.cancelledAt)}</Box>
                        {order.cancelledByName && <Box component="span" sx={{ display: 'block' }}>Por {order.cancelledByName}</Box>}
                        {order.cancellationReason && <Box component="span" title={order.cancellationReason} sx={{ display: 'block', color: tone.dangerInk, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>«{order.cancellationReason}»</Box>}
                      </Box>
                    ) : (
                      <Box component="span">
                        {inWorkshop && days !== null && <AgePill days={days} />}
                        <Box component="span" sx={{ display: 'block', color: tone.faint, fontSize: 12, mt: inWorkshop ? 0.25 : 0 }}>{inWorkshop ? `Ingresó ${formatShortDate(order.serviceDate)}` : formatShortDate(order.serviceDate)}</Box>
                      </Box>
                    )}
                    <Box component="span" sx={{ textAlign: 'right', fontWeight: 500, fontVariantNumeric: 'tabular-nums' }}>{formatMoney(order.total)}</Box>
                    <ChevronRightIcon sx={{ color: '#9AA6B8' }} fontSize="small" />
                  </Box>
                  </Box>
                );
              })}
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', px: 2.5, py: 1.5, color: tone.faint }}>
                <span>{total ? `${page * PAGE_SIZE + 1}–${Math.min(total, (page + 1) * PAGE_SIZE)} de ${total}` : ''}</span>
                <Stack direction="row" spacing={0.5}>
                  <IconButton aria-label="Página anterior" disabled={page === 0} onClick={() => update({ page: page > 1 ? String(page - 1) : null }, true)}><ChevronLeftIcon /></IconButton>
                  <IconButton aria-label="Página siguiente" disabled={(page + 1) * PAGE_SIZE >= total} onClick={() => update({ page: String(page + 1) }, true)}><ChevronRightIcon /></IconButton>
                </Stack>
              </Box>
            </Box>
          </Box>
        )}
        {towerPicker && (
          <TowerPicker
            anchorEl={towerPicker.anchor}
            onClose={() => setTowerPicker(null)}
            serviceExternalId={towerPicker.order.externalId}
            currentTowerId={towerPicker.order.tower?.externalId ?? null}
            vehicleLabel={snapshotVehicleHeadline(towerPicker.order).headline}
          />
        )}
      </PageContainer>
    </PageCanvas>
  );
};
