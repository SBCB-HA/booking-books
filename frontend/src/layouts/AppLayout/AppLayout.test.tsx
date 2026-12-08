import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AppLayout from './AppLayout';

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 401 })));
});

function renderLayout(variant?: 'default' | 'auth') {
  return render(<MemoryRouter><AppLayout variant={variant}><p>Nội dung</p></AppLayout></MemoryRouter>);
}

describe('AppLayout footer disclosure', () => {
  it('shows the short simulation disclosure in the sidebar footer', async () => {
    renderLayout();
    expect(await screen.findByText('Bản demo – đặt phòng chỉ là mô phỏng.')).toBeInTheDocument();
    expect(screen.queryByText(/Dữ liệu demo/)).not.toBeInTheDocument();
  });

  it('shows the disclosure in the footer of the sign-in layout', () => {
    renderLayout('auth');
    expect(screen.getByText(/Bản demo – đặt phòng chỉ là mô phỏng\./)).toBeInTheDocument();
  });
});
