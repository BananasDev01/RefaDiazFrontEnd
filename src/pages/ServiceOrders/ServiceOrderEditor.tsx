import { yupResolver } from '@hookform/resolvers/yup';
import CheckIcon from '@mui/icons-material/Check';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import CloudOffOutlinedIcon from '@mui/icons-material/CloudOffOutlined';
import AddTaskOutlinedIcon from '@mui/icons-material/AddTaskOutlined';
import PrintOutlinedIcon from '@mui/icons-material/PrintOutlined';
import SaveOutlinedIcon from '@mui/icons-material/SaveOutlined';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import { useCallback, useRef, useState } from 'react';
import { FormProvider, useForm, useWatch } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { v4 as uuidv4 } from 'uuid';
import { OrderTowerControl } from '../../components/towers/OrderTowerControl';
import { useClient } from '../../hooks/useClients';
import { useServiceOrderMutations } from '../../hooks/useServiceOrders';
import type { ReportedFailureType, ServiceOrder, ServiceOrderCategory, ServiceOrderFormValues } from '../../types/serviceOrder.types';
import { draftKey, readDraft } from './serviceOrderDrafts';
import { createFormValues } from './serviceOrderFormData';
import { serviceOrderSchema } from './serviceOrderSchema';
import { useServiceDraft } from './useServiceDraft';
import { ConditionsSection } from './editor/ConditionsSection';
import { DiagnosisSection } from './editor/DiagnosisSection';
import { ReceptionSection } from './editor/ReceptionSection';
import { SummaryAside } from './editor/SummaryAside';
import { usePdfDocuments } from './editor/usePdfDocuments';
import { daysLabel, daysSince, folioLabel, formatMoney, formatShortDate, snapshotVehicleHeadline, vehicleName } from './serviceOrderUtils';
import { useTotals } from './editor/useFormSelector';
import { CategoryPill, PageCanvas, PageContainer, StatusPill } from './ui';
import { APP_BAR_HEIGHT, tone } from './tokens';

interface ServiceOrderEditorProps {
  order?: ServiceOrder;
  failureTypes: ReportedFailureType[];
  draftId?: string;
  initialClientId?: number | null;
  initialVehicleId?: number | null;
  initialCategory?: ServiceOrderCategory;
  returnTo?: string;
}

/** Own subscription so the header total updates without re-rendering the whole editor. */
const HeaderTotal = ({ divider }: { divider: boolean }) => {
  const { total } = useTotals();
  return (
    <Box sx={{ textAlign: 'right', pr: 1, borderRight: divider ? 1 : 0, borderColor: tone.border }}>
      <Typography sx={{ fontSize: 12, color: tone.faint, lineHeight: 1.2 }}>Total</Typography>
      <Typography data-testid="so-header-total" sx={{ fontSize: 18, fontWeight: 900, color: tone.ink, fontVariantNumeric: 'tabular-nums', lineHeight: 1.2 }}>{formatMoney(total)}</Typography>
    </Box>
  );
};

const initialValues = (failureTypes: ReportedFailureType[], order?: ServiceOrder, clientId?: number | null, vehicleId?: number | null, category?: ServiceOrderCategory) => {
  const values = createFormValues(failureTypes, order, clientId, category);
  if (!order && clientId && vehicleId && values.category === 'VEHICLE') values.clientVehicleId = vehicleId;
  return values;
};

export const ServiceOrderEditor = ({ order: initialOrder, failureTypes, draftId, initialClientId, initialVehicleId, initialCategory, returnTo }: ServiceOrderEditorProps) => {
  const navigate = useNavigate();
  const [externalId] = useState(() => initialOrder?.externalId ?? draftId ?? uuidv4());
  const [storageKey] = useState(() => draftKey(externalId));
  const [recovery] = useState(() => {
    if (initialOrder?.status === 'CANCELLED') return null;
    const record = readDraft(storageKey);
    // A clean local checkpoint must never hide a newer server version.
    return initialOrder && record?.syncedValues === JSON.stringify(record?.values) ? null : record;
  });
  const methods = useForm<ServiceOrderFormValues>({
    resolver: yupResolver(serviceOrderSchema),
    defaultValues: recovery
      ? {
        ...recovery.values,
        // Captures saved before part orders existed were always vehicle orders.
        category: recovery.values.category ?? 'VEHICLE',
        partDescription: recovery.values.partDescription ?? '',
        reportedFailures: recovery.values.reportedFailures.map((row) => ({ ...row, externalId: row.externalId ?? uuidv4() })),
        radiatorObstructionLevel: recovery.values.radiatorObstructionLevel ?? 0,
      }
      : initialValues(failureTypes, initialOrder, initialClientId, initialVehicleId, initialCategory),
  });
  const { control, handleSubmit, formState: { isDirty, isSubmitting } } = methods;
  // A capture started here saves itself (and opens in progress); a reopened order saves explicitly.
  const autosave = useServiceDraft(storageKey, externalId, methods, initialOrder, failureTypes, !initialOrder);
  const { completeServiceOrder, deleteServiceOrder, restoreServiceOrder, isTransitioning } = useServiceOrderMutations();
  const [transition, setTransition] = useState<'complete' | 'delete' | 'restore' | null>(null);
  const [deleteReason, setDeleteReason] = useState('');

  const order = autosave.order;
  // Completed orders stay editable on request; only deleted ones are a closed record.
  const isClosed = order?.status === 'CANCELLED';
  const readOnly = isClosed || isTransitioning || isSubmitting;
  const busy = autosave.busy || isTransitioning;
  const pdfDisabled = !autosave.synced || busy;
  const pdf = usePdfDocuments(order, failureTypes, pdfDisabled);
  const clientId = useWatch({ control, name: 'clientId' });
  const category = useWatch({ control, name: 'category' });
  const clientVehicleId = useWatch({ control, name: 'clientVehicleId' });
  const partDescription = useWatch({ control, name: 'partDescription' });
  const serviceDate = useWatch({ control, name: 'serviceDate' });
  const { data: client } = useClient(clientId);
  const vehicle = category === 'VEHICLE' ? client?.vehicles.find((candidate) => candidate.clientVehicleId === clientVehicleId) : undefined;
  const back = returnTo ?? `/service-orders`;

  const [missingReasonExit, setMissingReasonExit] = useState<string | null>(null);
  const leaveTo = async (path: string, confirmedWithoutReason = false) => {
    const values = methods.getValues();
    // A new capture warns before leaving without the reason, so nobody thinks it was lost.
    if (!initialOrder && !confirmedWithoutReason && !values.reportedFailureSummary.trim() && await serviceOrderSchema.isValid(values)) {
      setMissingReasonExit(path);
      return;
    }
    // A new capture is saved right away instead of waiting for the idle save.
    if (!initialOrder && !autosave.synced && await serviceOrderSchema.isValid(values)) {
      try {
        await autosave.save();
        navigate(path);
        return;
      } catch {
        // The local copy stays; the question below decides.
      }
    }
    if (autosave.synced || !isDirty || window.confirm('Hay cambios sin guardar en el servidor. Se conservará la copia de este equipo. ¿Salir?')) navigate(path);
  };
  const leaveRef = useRef(leaveTo);
  leaveRef.current = leaveTo;
  // Stable callbacks keep the memoized sections from re-rendering with the editor.
  const openClient = useCallback((id: number) => leaveRef.current(`/clients/${id}`), []);
  const requestTransition = useCallback((next: 'complete' | 'delete' | 'restore') => {
    // The serial is only required to hand the order over, so captures can open without it.
    if (next === 'complete' && !methods.getValues('radiatorSerialNumber').trim()) {
      methods.setError('radiatorSerialNumber', { type: 'required', message: 'Captura el número de serie (o «SIN SERIE») para completar la orden.' });
      methods.setFocus('radiatorSerialNumber');
      return;
    }
    setDeleteReason('');
    setTransition(next);
  }, [methods]);

  const saveChanges = handleSubmit(async () => { await autosave.save().catch(() => undefined); });

  const confirmTransition = async () => {
    if (!transition) return;
    if (!order) { autosave.discardLocal(); navigate(back); return; }
    if (transition === 'restore') {
      const restored = await restoreServiceOrder({ externalId: order.externalId, expectedVersion: order.version });
      autosave.acceptTransition(restored);
      setTransition(null);
      return;
    }
    if (transition === 'delete') {
      const deleted = await deleteServiceOrder({ externalId: order.externalId, expectedVersion: order.version, reason: deleteReason.trim() });
      autosave.acceptTransition(deleted);
      setTransition(null);
      navigate(back);
      return;
    }
    await handleSubmit(async () => {
      const current = await autosave.save();
      const completed = await completeServiceOrder({ externalId: current.externalId, expectedVersion: current.version });
      autosave.acceptTransition(completed);
      setTransition(null);
    })();
  };

  const days = order?.status === 'IN_PROGRESS' ? daysSince(serviceDate) : null;
  const subtitle = [
    serviceDate && `Ingresó el ${formatShortDate(serviceDate)}`,
    days !== null && days > 0 && `${daysLabel(days)} abierta`,
    client?.clientName,
    category === 'PART' ? partDescription.trim() : vehicle && vehicleName(vehicle),
    vehicle?.color,
  ].filter(Boolean).join(' · ');

  const syncState = autosave.error
    ? { tone: tone.warnInk, icon: <CloudOffOutlinedIcon fontSize="small" />, text: 'Sin sincronizar' }
    : autosave.busy
      ? { tone: tone.faint, icon: <CircularProgress size={14} />, text: 'Guardando…' }
      : order && autosave.synced
        ? { tone: tone.success, icon: <CheckIcon fontSize="small" />, text: 'Todo guardado' }
        : !order && !isDirty && !autosave.recovered
          ? { tone: tone.faint, icon: null, text: 'Se guarda sola mientras capturas' }
          : { tone: tone.warnInk, icon: null, text: autosave.status || 'Cambios sin guardar' };

  const primaryLabel = order ? 'Guardar cambios' : 'Crear orden';

  return (
    <FormProvider {...methods}>
      <PageCanvas>
        <Box component="form" noValidate onSubmit={(event) => void saveChanges(event)}>
          <Box sx={{ position: 'sticky', top: APP_BAR_HEIGHT, zIndex: 10, bgcolor: tone.card, borderBottom: 1, borderColor: tone.border }}>
            <PageContainer sx={{ py: 1.75, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 2 }}>
              <Button startIcon={<ChevronLeftIcon />} onClick={() => void leaveTo(back)} sx={{ fontWeight: 500, pl: 0.5 }}>
                {returnTo?.startsWith(`/clients/`) ? 'Cliente' : 'Órdenes'}
              </Button>
              <Box sx={{ width: '1px', height: 28, bgcolor: tone.border }} />
              <Box sx={{ minWidth: 0, flex: '1 1 320px' }}>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: 1.25, rowGap: 0.5 }}>
                  <Typography component="h1" sx={{ fontSize: 22, fontWeight: 700, color: tone.ink, whiteSpace: 'nowrap' }}>
                    {order ? `Orden ${folioLabel(order)}` : 'Nueva orden'}
                  </Typography>
                  <CategoryPill category={category} />
                  {order && <StatusPill status={order.status} />}
                  {order?.status === 'IN_PROGRESS' && (
                    <OrderTowerControl serviceExternalId={order.externalId} vehicleLabel={snapshotVehicleHeadline(order).headline} />
                  )}
                </Box>
                {subtitle && <Typography sx={{ color: tone.faint, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{subtitle}</Typography>}
              </Box>
              {order && (
                <Tooltip title={pdfDisabled ? 'Se habilita en cuanto la captura queda guardada.' : 'Comprobante para entregar al cliente al recibir el vehículo o la pieza'}>
                  <span>
                    <Button variant="outlined" startIcon={<PrintOutlinedIcon />} disabled={pdfDisabled} onClick={() => pdf.actions.open('receipt')} sx={{ height: 40, borderRadius: 2, whiteSpace: 'nowrap' }}>
                      Imprimir comprobante
                    </Button>
                  </span>
                </Tooltip>
              )}
              <HeaderTotal divider={!isClosed} />
              {!isClosed && (
                <>
                  <Box aria-live="polite" sx={{ display: 'flex', alignItems: 'center', gap: 0.75, color: syncState.tone, fontSize: 13, fontWeight: 500 }}>
                    {syncState.icon}
                    {syncState.text}
                  </Box>
                  <Button
                    type="submit"
                    variant="contained"
                    disableElevation
                    startIcon={order ? <SaveOutlinedIcon /> : <AddTaskOutlinedIcon />}
                    disabled={busy || isSubmitting || Boolean(order && autosave.synced)}
                    sx={{ height: 40, px: 2.25, borderRadius: 2 }}
                  >
                    {busy ? 'Guardando…' : primaryLabel}
                  </Button>
                </>
              )}
            </PageContainer>
          </Box>

          <PageContainer sx={{ pt: 3, pb: 6 }}>
            {autosave.error && (
              <Alert
                severity="warning"
                sx={{ mb: 2.5 }}
                action={autosave.hasConflict
                  ? <Button color="inherit" disabled={busy} onClick={() => { if (window.confirm('¿Reemplazar esta captura con la versión del servidor? Se descartarán los cambios locales.')) void autosave.reloadServer().catch(() => undefined); }}>Usar versión guardada</Button>
                  : <Button color="inherit" disabled={busy} onClick={() => void saveChanges()}>Reintentar</Button>}
              >
                {autosave.error} La copia local, si pudo guardarse, sigue en este equipo.
              </Alert>
            )}
            {isClosed && (
              <Alert severity="warning" sx={{ mb: 2.5 }}>
                Esta orden fue eliminada{order?.cancelledByName ? ` por ${order.cancelledByName}` : ''}{order?.cancellationReason ? ` («${order.cancellationReason}»)` : ''}. Ya no aparece en las listas y se conserva como solo lectura; puedes restaurarla desde «Estado».
              </Alert>
            )}
            {order?.status === 'COMPLETED' && (
              <Alert severity="success" sx={{ mb: 2.5 }}>Orden completada. Puedes seguir editándola; tus cambios se guardan con «Guardar cambios».</Alert>
            )}

            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 1fr) 380px' }, gap: 3, alignItems: 'start' }}>
              <Box component="fieldset" disabled={readOnly} sx={{ border: 0, p: 0, m: 0, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2.5 }}>
                <ReceptionSection readOnly={readOnly} isNew={!initialOrder} onOpenClient={openClient} />
                <DiagnosisSection failureTypes={failureTypes} readOnly={readOnly} />
                <ConditionsSection readOnly={readOnly} />
              </Box>
              <Box
                component="aside"
                aria-label="Resumen de la orden"
                sx={{ minWidth: 0 }}
              >
                <SummaryAside
                  order={order}
                  failureTypes={failureTypes}
                  readOnly={readOnly}
                  synced={autosave.synced}
                  busy={busy}
                  canDiscardLocal={isDirty || autosave.recovered}
                  onRequestTransition={requestTransition}
                  pdf={pdf.actions}
                />
              </Box>
            </Box>
          </PageContainer>
        </Box>

        {pdf.dialog}
        <Dialog open={missingReasonExit !== null} onClose={() => setMissingReasonExit(null)} maxWidth="xs" fullWidth>
          <DialogTitle>Falta el motivo de ingreso</DialogTitle>
          <DialogContent>
            <Typography>La orden ya queda guardada en «En progreso», pero no tiene motivo de ingreso. ¿Quieres capturarlo antes de salir?</Typography>
          </DialogContent>
          <DialogActions>
            <Button color="inherit" onClick={() => { const path = missingReasonExit; setMissingReasonExit(null); if (path) void leaveTo(path, true); }}>Salir así</Button>
            <Button variant="contained" disableElevation onClick={() => { setMissingReasonExit(null); requestAnimationFrame(() => methods.setFocus('reportedFailureSummary')); }}>Capturar motivo</Button>
          </DialogActions>
        </Dialog>
        <Dialog open={transition !== null} onClose={() => !busy && setTransition(null)} maxWidth="xs" fullWidth>
          <DialogTitle>{transition === 'complete' ? 'Completar y entregar' : transition === 'restore' ? 'Restaurar orden' : order ? 'Eliminar orden' : 'Descartar captura'}</DialogTitle>
          <DialogContent>
            <Typography>
              {transition === 'complete'
                ? 'Se guardarán los cambios pendientes y la orden quedará como entregada. Podrás seguir editándola si hace falta.'
                : transition === 'restore' && order
                  ? `La orden ${folioLabel(order)} vuelve a las listas como ${order.completedAt ? 'completada' : 'en progreso'}.`
                : order
                  ? `La orden ${folioLabel(order)} dejará de aparecer en las listas y búsquedas. Su folio queda registrado como eliminado, con el motivo.`
                  : 'Se eliminará la captura de este equipo. Esta acción no se puede deshacer.'}
            </Typography>
            {transition === 'delete' && order && (
              <TextField
                autoFocus
                fullWidth
                required
                multiline
                minRows={2}
                label="Motivo"
                placeholder="Capturada por error, duplicada…"
                value={deleteReason}
                onChange={(event) => setDeleteReason(event.target.value)}
                slotProps={{ htmlInput: { maxLength: 500 } }}
                sx={{ mt: 2 }}
              />
            )}
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setTransition(null)} disabled={busy}>Volver</Button>
            <Button
              variant="contained"
              disableElevation
              color={transition === 'delete' ? 'error' : transition === 'restore' ? 'primary' : 'success'}
              onClick={() => void confirmTransition().catch(() => undefined)}
              disabled={busy || (transition === 'delete' && Boolean(order) && !deleteReason.trim())}
            >
              {busy ? 'Procesando…' : transition === 'delete' ? (order ? 'Eliminar' : 'Descartar') : transition === 'restore' ? 'Restaurar' : 'Confirmar'}
            </Button>
          </DialogActions>
        </Dialog>
      </PageCanvas>
    </FormProvider>
  );
};
