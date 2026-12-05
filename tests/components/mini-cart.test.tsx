import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MiniCartView } from '../../src/features/cart/MiniCart';
import type { CartSnapshot } from '../../src/features/cart/types';

const IMAGE = 'https://example.test/camiseta.jpg';

const cart: CartSnapshot = {
  cartId: 'CART-1',
  version: 4,
  items: [
    { sku: 'SKU-A', name: 'Camiseta Inka', imageUrl: IMAGE, quantity: 2, unitPrice: { amount: 79.9, currency: 'PEN' } },
    { sku: 'SKU-B', name: 'Zapatillas Andes', imageUrl: IMAGE, variantName: 'Talla 42', quantity: 1, unitPrice: { amount: 120, currency: 'PEN' } },
  ],
};

describe('Carrito lateral (catálogo y detalle de producto)', () => {
  it('muestra el total, la cantidad de artículos y los productos', () => {
    render(<MiniCartView cart={cart} status="ready" />);

    // 2 × 79.90 = 159.80 en la línea; 159.80 + 120 = 279.80 de total
    expect(screen.getByText('S/ 279.80')).toBeDefined();
    expect(screen.getByText('3 artículos en tu carrito')).toBeDefined();
    expect(screen.getByText('S/ 159.80')).toBeDefined();
    expect(screen.getByText('Camiseta Inka')).toBeDefined();
    expect(screen.getByText('Zapatillas Andes')).toBeDefined();
  });

  it('ofrece ir a pagar y ver el carrito', () => {
    render(<MiniCartView cart={cart} status="ready" />);

    expect(screen.getByRole('link', { name: 'Ver carrito' }).getAttribute('href')).toBe('/carrito');
    expect(screen.getByRole('link', { name: 'Ir a pagar' }).getAttribute('href')).toBe('/checkout?origen=carrito');
  });

  it('no inventa un total y no deja pagar si algún precio falta', () => {
    const pending: CartSnapshot = {
      ...cart,
      items: [{ sku: 'SKU-A', name: 'Camiseta Inka', imageUrl: IMAGE, quantity: 1 }],
    };
    render(<MiniCartView cart={pending} status="ready" />);

    expect(screen.getByText('Por confirmar')).toBeDefined();
    expect(screen.queryByText('S/ 0.00')).toBe(null);
    expect(screen.queryByRole('link', { name: 'Ir a pagar' })).toBe(null);
    expect(screen.getByText('Ir a pagar').getAttribute('aria-disabled')).toBe('true');
  });

  it('cambia cantidades y quita productos', () => {
    const onQuantityChange = vi.fn();
    const onRemove = vi.fn();
    render(<MiniCartView cart={cart} status="ready" onQuantityChange={onQuantityChange} onRemove={onRemove} />);

    fireEvent.click(screen.getByRole('button', { name: 'Aumentar cantidad de Camiseta Inka' }));
    expect(onQuantityChange).toHaveBeenCalledWith('SKU-A', 3);
    fireEvent.click(screen.getByRole('button', { name: 'Disminuir cantidad de Camiseta Inka' }));
    expect(onQuantityChange).toHaveBeenCalledWith('SKU-A', 1);
    fireEvent.click(screen.getByRole('button', { name: 'Quitar Zapatillas Andes del carrito' }));
    expect(onRemove).toHaveBeenCalledWith('SKU-B');
  });

  it('no permite bajar de 1 unidad ni subir de 99', () => {
    const edge: CartSnapshot = {
      ...cart,
      items: [
        { sku: 'SKU-A', name: 'Camiseta Inka', imageUrl: IMAGE, quantity: 1, unitPrice: { amount: 10, currency: 'PEN' } },
        { sku: 'SKU-B', name: 'Zapatillas Andes', imageUrl: IMAGE, quantity: 99, unitPrice: { amount: 10, currency: 'PEN' } },
      ],
    };
    render(<MiniCartView cart={edge} status="ready" />);

    expect((screen.getByRole('button', { name: 'Disminuir cantidad de Camiseta Inka' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'Aumentar cantidad de Zapatillas Andes' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('bloquea los controles mientras se guarda un cambio', () => {
    render(<MiniCartView cart={cart} status="ready" isBusy />);

    const list = screen.getByRole('list', { name: 'Productos en tu carrito' });
    within(list).getAllByRole('button').forEach((button) => {
      expect((button as HTMLButtonElement).disabled).toBe(true);
    });
  });

  it('muestra el estado vacío sin total ni botones de pago', () => {
    render(<MiniCartView cart={{ cartId: null, version: 0, items: [] }} status="empty" />);

    expect(screen.getByText(/Aún no agregaste productos/)).toBeDefined();
    expect(screen.queryByRole('link', { name: 'Ir a pagar' })).toBe(null);
    expect(screen.queryByText(/en tu carrito$/)).toBe(null);
  });

  it('muestra el error y permite reintentar', () => {
    const onRetry = vi.fn();
    render(<MiniCartView cart={null} status="error" errorMessage="Sin conexión con el carrito." onRetry={onRetry} />);

    expect(screen.getByRole('alert').textContent).toContain('Sin conexión con el carrito.');
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('avisa que está cargando', () => {
    render(<MiniCartView cart={null} status="loading" />);

    expect(screen.getByRole('status').textContent).toContain('Cargando tu carrito');
  });
});
