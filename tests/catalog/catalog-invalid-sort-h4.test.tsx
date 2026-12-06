import type { ReactNode } from 'react';
import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

const { useCatalogSpy } = vi.hoisted(() => ({ useCatalogSpy: vi.fn() }));

vi.mock('../../src/features/catalog/useCatalog', () => ({
  useCatalog: useCatalogSpy,
}));

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams('sort=PRICE_ASC'),
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock('next/link', () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

import { Catalog } from '../../src/features/catalog/Catalog';

it('rejects an unsupported sort URL before creating any catalog request', () => {
  render(<Catalog />);

  expect(screen.getByRole('alert').textContent).toContain('Revisa los criterios del catálogo');
  expect(screen.queryByLabelText('Ordenar por')).toBeNull();
  expect(useCatalogSpy).not.toHaveBeenCalled();
});
