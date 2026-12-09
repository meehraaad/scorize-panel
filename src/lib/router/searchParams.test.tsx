import { act, render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import { useSearchParams } from './searchParams';

/** Two updates before the page re-renders: the second must keep what the first did. */
function TwoFilters() {
  const [params, setParams] = useSearchParams();
  const patch = (key: string, value: string | null) => {
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (value === null) next.delete(key);
      else next.set(key, value);
      return next;
    });
  };
  return (
    <>
      <output>{params.toString()}</output>
      <button
        type="button"
        onClick={() => {
          patch('show', null);
          patch('team', 'visa');
        }}
      >
        both
      </button>
    </>
  );
}

describe('useSearchParams', () => {
  it('starts a functional update from the newest address, not the last render', async () => {
    const router = createMemoryRouter([{ path: '/', Component: TwoFilters }], {
      initialEntries: ['/?show=busy'],
    });
    render(<RouterProvider router={router} />);
    await act(async () => {
      screen.getByRole('button', { name: 'both' }).click();
      await Promise.resolve();
    });
    expect(router.state.location.search).toBe('?team=visa');
    expect(screen.getByRole('status')).toHaveTextContent('team=visa');
  });
});
