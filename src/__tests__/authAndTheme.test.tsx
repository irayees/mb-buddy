import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const mockSendPasswordResetEmail = vi.fn();
const mockSignInWithEmailAndPassword = vi.fn();
const mockCreateUserWithEmailAndPassword = vi.fn();
const mockSignInWithPopup = vi.fn();

vi.mock('firebase/auth', () => ({
  sendPasswordResetEmail: (...args: any[]) => mockSendPasswordResetEmail(...args),
  signInWithEmailAndPassword: (...args: any[]) => mockSignInWithEmailAndPassword(...args),
  createUserWithEmailAndPassword: (...args: any[]) => mockCreateUserWithEmailAndPassword(...args),
  signInWithPopup: (...args: any[]) => mockSignInWithPopup(...args),
  signOut: vi.fn(),
  updateProfile: vi.fn(),
}));

vi.mock('../firebase/config', () => ({
  auth: {},
  db: {},
  googleProvider: {},
}));

vi.mock('../services/profileService', () => ({
  getScoutProfile: vi.fn(),
  saveScoutProfile: vi.fn(),
}));

import { AuthPage } from '../pages/AuthPage';
import { mapAuthErrorMessage } from '../services/authService';

describe('Forgot Password flow & Firebase Auth error mapping', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('maps Firebase Auth error codes to clean user-friendly messages', () => {
    expect(mapAuthErrorMessage({ code: 'auth/user-not-found' })).toBe(
      'No account was found with that email address.'
    );
    expect(mapAuthErrorMessage({ code: 'auth/invalid-email' })).toBe(
      'Please enter a valid email address.'
    );
    expect(mapAuthErrorMessage({ code: 'auth/too-many-requests' })).toContain('Too many attempts');
    expect(mapAuthErrorMessage({ code: 'auth/invalid-credential' })).toContain(
      'Incorrect email or password'
    );
  });

  it('switches to Forgot Password mode pre-filled with email, sends reset link, and returns to Sign In', async () => {
    mockSendPasswordResetEmail.mockResolvedValueOnce(undefined);

    render(<AuthPage />);

    const emailInput = screen.getByLabelText(/email/i);
    fireEvent.change(emailInput, { target: { value: 'scout@example.com' } });

    fireEvent.click(screen.getByRole('button', { name: /forgot password\?/i }));

    // Email should remain pre-filled in reset mode
    expect(screen.getByLabelText(/email/i)).toHaveValue('scout@example.com');

    fireEvent.click(screen.getByRole('button', { name: /send reset link/i }));

    await waitFor(() => {
      expect(mockSendPasswordResetEmail).toHaveBeenCalledWith({}, 'scout@example.com');
      expect(
        screen.getByText(/Password reset link sent to/i)
      ).toBeInTheDocument();
      expect(screen.getByText(/Check your inbox and spam folder/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /back to sign in/i }));
    expect(screen.getByRole('button', { name: /^sign in$/i })).toBeInTheDocument();
  });

  it('validates invalid email in Forgot Password mode without calling Firebase', async () => {
    render(<AuthPage />);

    fireEvent.click(screen.getByRole('button', { name: /forgot password\?/i }));
    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'not-an-email' } });
    fireEvent.click(screen.getByRole('button', { name: /send reset link/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Please enter a valid email address.');
    });
    expect(mockSendPasswordResetEmail).not.toHaveBeenCalled();
  });
});

describe('Dark Mode toggle & localStorage persistence', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.classList.remove('dark');
  });

  it('toggles dark class on documentElement and persists theme in localStorage', () => {
    render(<AuthPage />);

    expect(document.documentElement.classList.contains('dark')).toBe(false);

    const toDarkBtn = screen.getByRole('button', { name: /switch to dark mode/i });
    fireEvent.click(toDarkBtn);

    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(window.localStorage.getItem('theme')).toBe('dark');

    const toLightBtn = screen.getByRole('button', { name: /switch to light mode/i });
    fireEvent.click(toLightBtn);

    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(window.localStorage.getItem('theme')).toBe('light');
  });

  it('initializes in dark mode when localStorage has theme=dark', () => {
    window.localStorage.setItem('theme', 'dark');
    render(<AuthPage />);

    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(screen.getByRole('button', { name: /switch to light mode/i })).toBeInTheDocument();
  });
});
