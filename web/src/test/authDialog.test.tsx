import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { AuthDialog, type AuthMode } from '../shell/AuthDialog';
import { renderWith } from './renderApp';

// The dialog only talks to the api layer; mock the calls, keep the copy and rules.
const api = vi.hoisted(() => ({
  signInWithPassword: vi.fn(),
  signUp: vi.fn(),
  requestPasswordReset: vi.fn(),
  resendSignupConfirmation: vi.fn(),
  signInWithGoogle: vi.fn(),
  fetchAuthCapabilities: vi.fn(),
  isHandleTaken: vi.fn(),
}));

vi.mock('../api/auth', async (importOriginal) => {
  const real = await importOriginal<typeof import('../api/auth')>();
  return {
    ...real,
    signInWithPassword: api.signInWithPassword,
    signUp: api.signUp,
    requestPasswordReset: api.requestPasswordReset,
    resendSignupConfirmation: api.resendSignupConfirmation,
    signInWithGoogle: api.signInWithGoogle,
    isHandleTaken: api.isHandleTaken,
    useAuthCapabilities: () => api.fetchAuthCapabilities(),
  };
});

function open(mode: AuthMode = 'signin', reason?: string) {
  const onClose = vi.fn();
  renderWith(<AuthDialog open initialMode={mode} reason={reason} onClose={onClose} />);
  return { onClose };
}

const email = () => screen.getByRole('textbox', { name: 'Email address' });
const password = () => screen.getByLabelText('Password');
const submit = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const alert = () => screen.getByRole('alert').textContent;

beforeEach(() => {
  api.isHandleTaken.mockResolvedValue(false);
  Object.values(api).forEach((f) => f.mockReset());
  api.fetchAuthCapabilities.mockReturnValue({ google: false, confirmEmail: true });
});

describe('AuthDialog: sign in', () => {
  it('is labelled by the mockup title and shows no GitHub button', () => {
    open();
    expect(screen.getByRole('dialog', { name: 'Sign in to Publisense' })).toBeTruthy();
    expect(screen.queryByText(/GitHub/)).toBeNull();
  });

  it('leads with Continue with Google as the primary button on both Sign in and Create account', () => {
    api.fetchAuthCapabilities.mockReturnValue({ google: true, confirmEmail: true });
    api.signInWithGoogle.mockResolvedValue({ error: null });
    const onBeforeSubmit = vi.fn();
    renderWith(<AuthDialog open initialMode="signup" onBeforeSubmit={onBeforeSubmit} onClose={vi.fn()} />);

    const signupGoogle = screen.getByRole('button', { name: 'Continue with Google' });
    const signupEmail = screen.getByRole('button', { name: 'Create account' });
    expect(signupGoogle.className).toContain('bg-brand');
    expect(signupEmail.className).toContain('border-line-strong');
    expect(screen.getByText('or continue with email')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    const signinGoogle = screen.getByRole('button', { name: 'Continue with Google' });
    const signinEmail = screen.getByRole('button', { name: 'Sign in' });
    expect(signinGoogle.className).toContain('bg-brand');
    expect(signinEmail.className).toContain('border-line-strong');

    fireEvent.click(signinGoogle);
    expect(onBeforeSubmit).toHaveBeenCalledTimes(1);
    expect(api.signInWithGoogle).toHaveBeenCalledTimes(1);
  });

  it('hides Google when the project does not report it', () => {
    open();
    expect(screen.queryByRole('button', { name: 'Continue with Google' })).toBeNull();
  });

  it('preloads auth capabilities while closed so opening Sign in does not shift the form', () => {
    api.fetchAuthCapabilities.mockReturnValue({ google: true, confirmEmail: true });
    renderWith(<AuthDialog open={false} onClose={vi.fn()} />);
    expect(api.fetchAuthCapabilities).toHaveBeenCalled();
  });

  it('validates in the mockup order before calling the api', async () => {
    open();
    submit('Sign in');
    expect(alert()).toBe('Enter a valid email address.');
    fireEvent.change(email(), { target: { value: 'a@b.co' } });
    submit('Sign in');
    expect(alert()).toBe('Enter your password.');
    expect(api.signInWithPassword).not.toHaveBeenCalled();
  });

  it('shows the api’s safe error and stays open', async () => {
    api.signInWithPassword.mockResolvedValue({ error: 'That email and password don’t match. Try again or reset your password.' });
    const { onClose } = open();
    fireEvent.change(email(), { target: { value: 'a@b.co' } });
    fireEvent.change(password(), { target: { value: 'nope' } });
    submit('Sign in');
    await waitFor(() => expect(alert()).toBe('That email and password don’t match. Try again or reset your password.'));
    expect(onClose).not.toHaveBeenCalled();
  });

  it('closes and confirms on success', async () => {
    api.signInWithPassword.mockResolvedValue({ error: null });
    const { onClose } = open();
    fireEvent.change(email(), { target: { value: ' a@b.co ' } });
    fireEvent.change(password(), { target: { value: 'secret-pass' } });
    submit('Sign in');
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(api.signInWithPassword).toHaveBeenCalledWith('a@b.co', 'secret-pass');
    expect(await screen.findByText('Signed in')).toBeTruthy();
  });

  it('uses action-specific title and copy by trigger, and adapts the verb when switching views', () => {
    open('signup', 'upvote');
    expect(screen.getByRole('dialog', { name: 'Save your upvote' })).toBeTruthy();
    expect(screen.getByText('Sign up to add your vote and get notified when its status changes.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Forgot password?' })).toBeNull();
    expect(screen.getByText('Already have an account?')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(screen.getByRole('dialog', { name: 'Save your upvote' })).toBeTruthy();
    expect(screen.getByText('Sign in to add your vote and get notified when its status changes.')).toBeTruthy();
  });
});

describe('AuthDialog: sign up', () => {
  it('switches from sign in and asks for a name and an 8-character password', async () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Create an account' }));
    expect(screen.getByRole('dialog', { name: 'Create your account' })).toBeTruthy();
    fireEvent.change(email(), { target: { value: 'new@b.co' } });
    submit('Create account');
    expect(alert()).toBe('Add your name.');
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'Nia' } });
    fireEvent.change(password(), { target: { value: 'short' } });
    submit('Create account');
    expect(alert()).toBe('Use at least 8 characters.');
    expect(screen.getByText('At least 8 characters')).toBeTruthy();
    expect(api.signUp).not.toHaveBeenCalled();
  });

  it('asks the user to confirm their email when the project requires it', async () => {
    api.signUp.mockResolvedValue({ error: null, needsConfirmation: true });
    const { onClose } = open('signup');
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'Nia' } });
    fireEvent.change(email(), { target: { value: 'new@b.co' } });
    fireEvent.change(password(), { target: { value: 'Long-enough-1' } });
    submit('Create account');
    expect(await screen.findByRole('dialog', { name: 'Confirm your email' })).toBeTruthy();
    expect(screen.getByText(/Open the link we sent to new@b.co/)).toBeTruthy();
    expect(screen.getByText(/Check your spam folder/)).toBeTruthy();
    expect(api.signUp).toHaveBeenCalledWith('Nia', 'new@b.co', 'Long-enough-1', 'new', { chosen: false });
    expect(onClose).not.toHaveBeenCalled();
  });

  it('closes with a toast when no confirmation is needed', async () => {
    api.signUp.mockResolvedValue({ error: null, needsConfirmation: false });
    const { onClose } = open('signup');
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'Nia' } });
    fireEvent.change(email(), { target: { value: 'new@b.co' } });
    fireEvent.change(password(), { target: { value: 'Long-enough-1' } });
    submit('Create account');
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(await screen.findByText('Account created')).toBeTruthy();
  });

  it('does not display a handle input or password strength bars', () => {
    open('signup');
    expect(screen.queryByRole('textbox', { name: 'Handle' })).toBeNull();
    expect(screen.getByRole('textbox', { name: 'Name' })).toBeTruthy();
    expect(screen.getByRole('textbox', { name: 'Email address' })).toBeTruthy();
    expect(screen.getByLabelText('Password')).toBeTruthy();
    expect(screen.getByText('At least 8 characters')).toBeTruthy();
  });

  it('automatically derives the handle from the email on sign up', async () => {
    api.signUp.mockResolvedValue({ error: null, needsConfirmation: true });
    open('signup');
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'Nia' } });
    fireEvent.change(email(), { target: { value: 'nia_builds@b.co' } });
    fireEvent.change(password(), { target: { value: 'Long-enough-1' } });
    submit('Create account');
    await screen.findByRole('dialog', { name: 'Confirm your email' });
    expect(api.signUp).toHaveBeenCalledWith('Nia', 'nia_builds@b.co', 'Long-enough-1', 'nia_builds', { chosen: false });
  });

  it('pads handles shorter than 3 characters when deriving from email', async () => {
    api.signUp.mockResolvedValue({ error: null, needsConfirmation: true });
    open('signup');
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'Al' } });
    fireEvent.change(email(), { target: { value: 'al@b.co' } });
    fireEvent.change(password(), { target: { value: 'Long-enough-1' } });
    submit('Create account');
    await screen.findByRole('dialog', { name: 'Confirm your email' });
    expect(api.signUp).toHaveBeenCalledWith('Al', 'al@b.co', 'Long-enough-1', 'al_user', { chosen: false });
  });
});

describe('AuthDialog: confirm your email', () => {
  async function signUpNia() {
    api.signUp.mockResolvedValue({ error: null, needsConfirmation: true });
    open('signup');
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'Nia' } });
    fireEvent.change(email(), { target: { value: 'new@b.co' } });
    fireEvent.change(password(), { target: { value: 'Long-enough-1' } });
    await act(async () => submit('Create account'));
    expect(screen.getByRole('dialog', { name: 'Confirm your email' })).toBeTruthy();
  }

  it('mentions spam and lets the visitor resend immediately the first time, then counts down', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: false, toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
    try {
      api.resendSignupConfirmation.mockResolvedValue({ error: null });
      await signUpNia();
      expect(screen.getByText(/Check your spam folder/)).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Resend email' })).toBeTruthy();
      await act(async () => submit('Resend email'));
      expect(api.resendSignupConfirmation).toHaveBeenCalledWith('new@b.co');
      expect(screen.getByText('Confirmation email sent')).toBeTruthy();
      expect(screen.getByText(/Sent again\. Check your spam folder too\. You can resend in/)).toBeTruthy();
      expect(screen.getByText('1:00')).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Resend email' })).toBeNull();
      await act(async () => {
        vi.advanceTimersByTime(18_000);
      });
      expect(screen.getByText('0:42')).toBeTruthy();
      await act(async () => {
        vi.advanceTimersByTime(42_000);
      });
      expect(screen.getByRole('button', { name: 'Resend email' })).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows friendly copy when the resend is throttled', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: false, toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
    try {
      api.resendSignupConfirmation.mockResolvedValue({ error: 'We just sent one. Wait a minute, then try again.' });
      await signUpNia();
      await act(async () => submit('Resend email'));
      expect(alert()).toBe('We just sent one. Wait a minute, then try again.');
      expect(screen.queryByRole('button', { name: 'Resend email' })).toBeNull(); // a fresh minute
    } finally {
      vi.useRealTimers();
    }
  });

  it('goes back to sign-up with the email kept and editable', async () => {
    await signUpNia();
    submit('Use a different email');
    expect(screen.getByRole('dialog', { name: 'Create your account' })).toBeTruthy();
    expect((email() as HTMLInputElement).value).toBe('new@b.co');
    expect((screen.getByRole('textbox', { name: 'Name' }) as HTMLInputElement).value).toBe('Nia');
    fireEvent.change(email(), { target: { value: 'nia@b.co' } });
    expect((email() as HTMLInputElement).value).toBe('nia@b.co');
  });
});

describe('AuthDialog: forgot → sent', () => {
  it('answers the same way whether or not the email has an account', async () => {
    api.requestPasswordReset.mockResolvedValue({ error: null });
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Forgot password?' }));
    expect(screen.getByRole('dialog', { name: 'Reset your password' })).toBeTruthy();
    expect(screen.queryByLabelText('Password')).toBeNull();
    fireEvent.change(email(), { target: { value: 'who@b.co' } });
    submit('Send reset link');
    expect(await screen.findByRole('dialog', { name: 'Check your email' })).toBeTruthy();
    expect(screen.getByText('If who@b.co has an account, a reset link is on its way. It expires in 1 hour.')).toBeTruthy();
  });

  it('counts down before Resend on the sent step, then goes back to sign in', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: false, toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
    try {
      api.requestPasswordReset.mockResolvedValue({ error: null });
      open('forgot');
      fireEvent.change(email(), { target: { value: 'who@b.co' } });
      await act(async () => submit('Send reset link'));
      expect(screen.getByRole('dialog', { name: 'Check your email' })).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Resend' })).toBeNull();
      expect(screen.getByText('1:00')).toBeTruthy();
      await act(async () => {
        vi.advanceTimersByTime(60_000);
      });
      await act(async () => submit('Resend'));
      expect(api.requestPasswordReset).toHaveBeenLastCalledWith('who@b.co');
      expect(screen.getByText('Sent another link')).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Resend' })).toBeNull();
      submit('Back to sign in');
      expect(screen.getByRole('dialog', { name: 'Sign in to Publisense' })).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  it('only stops on a throttle or a network failure', async () => {
    api.requestPasswordReset.mockResolvedValue({ error: 'Too many tries. Wait a minute, then try again.' });
    open('forgot');
    fireEvent.change(email(), { target: { value: 'who@b.co' } });
    submit('Send reset link');
    await waitFor(() => expect(alert()).toBe('Too many tries. Wait a minute, then try again.'));
    expect(screen.getByRole('dialog', { name: 'Reset your password' })).toBeTruthy();
  });
});
