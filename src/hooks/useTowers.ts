import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from '../contexts/SnackbarContext';
import { assignServiceTower, listWorkshopTowers, replaceWorkshopTowers } from '../services/ServiceOrderService';
import type { WorkshopTower, WorkshopTowerInput } from '../types/serviceOrder.types';
import { serviceOrderQueryKeys } from './useServiceOrders';

export const towerQueryKey = ['service-orders', 'towers'] as const;
// Stable while loading, so screens that copy the list into local state do not loop.
const NO_TOWERS: WorkshopTower[] = [];

export const useWorkshopTowers = (enabled = true) => {
  const query = useQuery({ queryKey: towerQueryKey, queryFn: listWorkshopTowers, enabled, staleTime: 30_000 });
  return { towers: query.data ?? NO_TOWERS, isLoading: query.isLoading, isError: query.isError };
};

export const useTowerMutations = () => {
  const queryClient = useQueryClient();
  const { showSnackbar } = useSnackbar();

  // A swap moves another order too, so lists and open orders refresh together.
  const refreshOrders = (towers: WorkshopTower[]) => {
    queryClient.setQueryData(towerQueryKey, towers);
    void queryClient.invalidateQueries({ queryKey: serviceOrderQueryKeys.lists() });
    void queryClient.invalidateQueries({ queryKey: serviceOrderQueryKeys.details() });
  };

  const assign = useMutation({
    mutationFn: ({ serviceExternalId, towerExternalId }: { serviceExternalId: string; towerExternalId: string | null }) =>
      assignServiceTower(serviceExternalId, towerExternalId),
    onSuccess: refreshOrders,
    onError: (error: Error) => showSnackbar(`No se pudo cambiar la torre: ${error.message}`, 'error'),
  });

  const replace = useMutation({
    mutationFn: (towers: WorkshopTowerInput[]) => replaceWorkshopTowers(towers),
    onSuccess: (towers) => {
      refreshOrders(towers);
      showSnackbar('Torres guardadas.', 'success');
    },
    onError: (error: Error) => showSnackbar(`No se pudieron guardar las torres: ${error.message}`, 'error'),
  });

  return { assign, replace };
};
