import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { SnackbarProvider } from '../../contexts/SnackbarContext';
import { server } from '../../mocks/server';
import { TowersAdminPage } from '../../pages/Admin/TowersAdminPage';
import { TowerAssignInput } from '../../pages/ServiceOrders/TowerAssignInput';
import type { WorkshopTower } from '../../types/serviceOrder.types';
import { TowerPicker } from './TowerPicker';

const apiBaseUrl = import.meta.env.VITE_API_REFA_BASE_PATH || '/api';
const ORDER = '6bf739bd-6caf-4470-9900-a5a99f8e39e4';
const OTHER = '7cf739bd-6caf-4470-9900-a5a99f8e39e4';
const towers: WorkshopTower[] = [
  { externalId: '10000000-0000-4000-8000-000000000001', name: '1V', color: 'GREEN', displayOrder: 1, service: null },
  { externalId: '10000000-0000-4000-8000-000000000002', name: '2V', color: 'GREEN', displayOrder: 2, service: { externalId: OTHER, folioSeries: 'SER', folioNumber: 5012, label: 'BMW X3' } },
];

const wrap = (children: ReactNode) => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <SnackbarProvider>
        <MemoryRouter>{children}</MemoryRouter>
      </SnackbarProvider>
    </QueryClientProvider>,
  );
};

describe('torres', () => {
  it('el menú avisa del intercambio y asigna la torre ocupada', async () => {
    let assigned: unknown = null;
    server.use(
      http.get(`${apiBaseUrl}/services/towers`, () => HttpResponse.json(towers)),
      http.put(`${apiBaseUrl}/services/${ORDER}/tower`, async ({ request }) => {
        assigned = await request.json();
        return HttpResponse.json(towers);
      }),
    );
    const anchor = document.createElement('button');
    document.body.appendChild(anchor);
    wrap(<TowerPicker anchorEl={anchor} onClose={() => undefined} serviceExternalId={ORDER} currentTowerId={null} vehicleLabel="Kia Rio" />);

    const occupied = await screen.findByRole('button', { name: 'Torre 2V, ocupada por BMW X3 (5012)' });
    fireEvent.mouseEnter(occupied.parentElement as HTMLElement);
    expect(screen.getByText('2V la tiene BMW X3 (5012). Se intercambian.')).toBeInTheDocument();
    fireEvent.click(occupied);
    await waitFor(() => expect(assigned).toEqual({ towerExternalId: towers[1].externalId }));
  });

  it('en el corte diario una torre que no existe no se guarda', async () => {
    let calls = 0;
    server.use(http.put(`${apiBaseUrl}/services/${ORDER}/tower`, () => { calls += 1; return HttpResponse.json(towers); }));
    wrap(<TowerAssignInput index={0} serviceExternalId={ORDER} current={null} towers={towers} />);
    const input = screen.getByRole('textbox', { name: 'Torre' });
    fireEvent.change(input, { target: { value: '9z' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(await screen.findByText('No existe la torre «9Z».')).toBeInTheDocument();
    fireEvent.change(input, { target: { value: '1v' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => expect(calls).toBe(1));
    // Leaving the field after Enter does not save it again.
    fireEvent.blur(input);
    fireEvent.change(input, { target: { value: '2v' } });
    fireEvent.blur(input);
    await waitFor(() => expect(calls).toBe(2));
  });

  it('administra nombres y colores y no deja repetir nombres', async () => {
    let saved: unknown = null;
    server.use(
      http.get(`${apiBaseUrl}/services/towers`, () => HttpResponse.json(towers)),
      http.put(`${apiBaseUrl}/services/towers`, async ({ request }) => {
        saved = await request.json();
        return HttpResponse.json(towers);
      }),
    );
    wrap(<TowersAdminPage />);
    expect(await screen.findByRole('textbox', { name: 'Nombre de la torre 2' })).toHaveValue('2V');
    expect(screen.queryByText(/BMW X3/)).not.toBeInTheDocument();

    fireEvent.change(screen.getByRole('textbox', { name: 'Nombre de la nueva torre' }), { target: { value: '1v' } });
    fireEvent.click(screen.getByRole('button', { name: 'Agregar torre' }));
    expect(screen.getAllByText('Nombre repetido')).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Guardar' })).toBeDisabled();

    fireEvent.change(screen.getByRole('textbox', { name: 'Nombre de la torre 3' }), { target: { value: '10' } });
    fireEvent.click(screen.getAllByRole('radio', { name: 'Gris' })[2]);
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(saved).toEqual({
      towers: [
        { externalId: towers[0].externalId, name: '1V', color: 'GREEN' },
        { externalId: towers[1].externalId, name: '2V', color: 'GREEN' },
        { externalId: null, name: '10', color: 'GRAY' },
      ],
    }));
  });
});
