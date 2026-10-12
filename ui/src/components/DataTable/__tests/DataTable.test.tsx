import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DataTable, type Column } from '../DataTable.js';

interface Row {
  id: string;
  surface: string;
  critical: boolean;
}
const rows: Row[] = [
  { id: 'map-validate', surface: 'cli', critical: true },
  { id: 'map-pack', surface: 'cli', critical: true },
  { id: 'module-model', surface: 'map-authoring', critical: false },
];
const columns: Column<Row>[] = [
  { key: 'id', header: 'Feature', render: (r) => r.id },
  { key: 'n', header: '7d', align: 'end', render: () => 3 },
];

describe('DataTable', () => {
  it('inserts a group row when the group changes', () => {
    render(<DataTable caption="Features" columns={columns} rows={rows} getRowKey={(r) => r.id} getGroup={(r) => `surface:${r.surface}`} />);
    const groups = screen.getAllByRole('rowheader');
    expect(groups.map((g) => g.textContent)).toEqual(['surface:cli', 'surface:map-authoring']);
    expect(screen.getByRole('table', { name: 'Features' })).toBeInTheDocument();
  });

  it('marks selected and at-risk rows and activates rows by click or keyboard', async () => {
    const onRowClick = vi.fn();
    render(
      <DataTable
        columns={columns}
        rows={rows}
        getRowKey={(r) => r.id}
        selectedKey="map-pack"
        isRowAtRisk={(r) => r.critical}
        onRowClick={onRowClick}
      />,
    );
    const body = screen.getAllByRole('row').slice(1);
    expect(body[1]).toHaveAttribute('aria-selected', 'true');
    expect(body[0]).toHaveAttribute('data-risk', 'true');
    expect(body[2]).not.toHaveAttribute('data-risk');
    await userEvent.click(within(body[2]).getByText('module-model'));
    body[0].focus();
    await userEvent.keyboard('{Enter}');
    expect(onRowClick.mock.calls.map(([r]) => r.id)).toEqual(['module-model', 'map-validate']);
  });
});
