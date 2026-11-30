import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, it } from 'vitest';

import { startTheme, useThemeChoice } from '@/lib/theme';
import { renderApp, signIn } from '@/test/render';

const theme = () => document.documentElement.getAttribute('data-theme');

describe('theme switch', () => {
  beforeAll(() => startTheme());

  it('follows the system until flipped, then remembers the choice', async () => {
    // jsdom has no prefers-color-scheme, so "system" resolves to light.
    expect(theme()).toBe('light');
    signIn();
    renderApp('/');
    const brand = (
      await screen.findByRole('complementary', { name: 'Admin navigation' })
    ).querySelector('.brand') as HTMLElement;
    const toggle = within(brand).getByRole('switch', { name: 'Dark mode' });
    expect((toggle as HTMLInputElement).checked).toBe(false);

    await userEvent.setup().click(toggle);
    await waitFor(() => expect(theme()).toBe('dark'));
    expect(
      JSON.parse(localStorage.getItem('abotsari.admin.theme')!).state.choice,
    ).toBe('dark');

    await userEvent.setup().click(toggle);
    await waitFor(() => expect(theme()).toBe('light'));
    expect(useThemeChoice.getState().choice).toBe('light');
  });

  it('is on the sign-in page too, beside the logo', async () => {
    renderApp('/login');
    expect(
      await screen.findByRole('switch', { name: 'Dark mode' }),
    ).toBeTruthy();
  });
});
