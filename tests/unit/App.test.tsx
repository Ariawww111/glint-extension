import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { App } from '../../entrypoints/sidepanel/App';

describe('Side Panel App', () => {
  it('renders Glint heading and empty state prompt', async () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Glint' })).toBeInTheDocument();
    expect(await screen.findByText(/还没有记录/)).toBeInTheDocument();
  });
});
