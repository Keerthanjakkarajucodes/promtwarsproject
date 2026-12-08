import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

afterEach(cleanup);
import { authErrorMessage } from '../lib/firebase';
import { SignIn, validateAuth } from '../pages/SignIn';

const signIn = vi.fn();
const signUp = vi.fn();
let mockUser: { id: string; name: string; demo: boolean; kind: string; email?: string } = { id: 'u_x', name: 'Guest 123', demo: false, kind: 'guest' };

vi.mock('../lib/app-context', () => ({
  useApp: () => ({ user: mockUser, accountsEnabled: true, signIn, signUp, switchPersona: vi.fn() }),
}));

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/signin" element={<SignIn />} />
        <Route path="/my-reports" element={<p>My reports page</p>} />
        <Route path="/report/lost" element={<p>Lost form</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('account validation', () => {
  it('requires a name, a valid email and a strong password to sign up', () => {
    expect(validateAuth('signup', { name: '', email: 'bad', password: 'short' })).toEqual({
      name: expect.stringMatching(/name/i), email: expect.stringMatching(/valid email/i), password: expect.stringMatching(/8 characters/),
    });
    expect(validateAuth('signup', { name: 'Priya', email: 'priya@college.edu', password: 'lostmybag9' })).toEqual({});
  });
  it('does not apply sign-up password rules when signing in', () => {
    expect(validateAuth('signin', { name: '', email: 'priya@college.edu', password: 'x' })).toEqual({});
  });
  it('maps Firebase errors to helpful, non-revealing messages', () => {
    expect(authErrorMessage({ code: 'auth/user-not-found' })).toBe(authErrorMessage({ code: 'auth/wrong-password' }));
    expect(authErrorMessage({ code: 'auth/email-already-in-use' })).toMatch(/already exists/);
    expect(authErrorMessage({ code: 'auth/too-many-requests' })).toMatch(/wait/);
  });
});

describe('sign-in page', () => {
  beforeEach(() => {
    signIn.mockReset();
    signUp.mockReset();
    mockUser = { id: 'u_x', name: 'Guest 123', demo: false, kind: 'guest' };
  });

  it('shows inline errors and does not call Firebase when the form is invalid', async () => {
    renderAt('/signin?mode=signup');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
    expect(screen.getByLabelText('Your name')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
    expect(signUp).not.toHaveBeenCalled();
  });

  it('signs up and returns to the page the person came from', async () => {
    signUp.mockResolvedValue({ id: 'fb_1', name: 'Priya K.', demo: false, kind: 'account' });
    renderAt('/signin?mode=signup&next=%2Freport%2Flost');
    await userEvent.type(screen.getByLabelText('Your name'), 'Priya Kumar');
    await userEvent.type(screen.getByLabelText('Email'), 'priya@college.edu');
    await userEvent.type(screen.getByLabelText('Password'), 'lostmybag9');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
    expect(signUp).toHaveBeenCalledWith('Priya Kumar', 'priya@college.edu', 'lostmybag9');
    await waitFor(() => expect(screen.getByText('Lost form')).toBeInTheDocument());
  });

  it('shows a friendly error and clears the password when sign-in fails', async () => {
    signIn.mockRejectedValue({ code: 'auth/invalid-credential' });
    renderAt('/signin');
    await userEvent.type(screen.getByLabelText('Email'), 'priya@college.edu');
    await userEvent.type(screen.getByLabelText('Password'), 'wrongpass1');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/don’t match an account/);
    expect(screen.getByLabelText('Password')).toHaveValue('');
  });

  it('ignores off-site redirect targets', async () => {
    signIn.mockResolvedValue({ id: 'fb_1', name: 'Priya K.', demo: false, kind: 'account' });
    renderAt('/signin?next=%2F%2Fevil.example');
    await userEvent.type(screen.getByLabelText('Email'), 'priya@college.edu');
    await userEvent.type(screen.getByLabelText('Password'), 'whatever1');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    await waitFor(() => expect(screen.getByText('My reports page')).toBeInTheDocument());
  });
});
