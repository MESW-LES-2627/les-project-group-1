import { afterEach, beforeEach, describe, expect, it, mock } from 'bun:test';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LoginForm } from '../src/components/LoginForm';
import { ForgotPassword } from '../src/components/ForgotPassword';
import { ResetPassword } from '../src/components/ResetPassword';
import { EmailGate } from '../src/components/EmailGate';

const originalFetch = globalThis.fetch;

beforeEach(() => {
  globalThis.fetch = originalFetch;
});

afterEach(() => {
  cleanup();
  globalThis.fetch = originalFetch;
});

describe('LoginForm', () => {
  function renderLogin(overrides: Partial<Parameters<typeof LoginForm>[0]> = {}) {
    return render(
      <LoginForm
        email=""
        password=""
        onEmailChange={mock()}
        onPasswordChange={mock()}
        onSubmit={mock((e) => e.preventDefault())}
        loading={false}
        error={null}
        onSwitchToRegister={mock()}
        onBackToAuction={mock()}
        onSwitchToForgotPassword={mock()}
        {...overrides}
      />
    );
  }

  it('renders error alert and loading state', () => {
    renderLogin({ loading: true, error: 'Invalid credentials' });

    expect(screen.getByRole('alert')).toHaveTextContent('Invalid credentials');
    expect(screen.getByRole('button', { name: 'LOGGING IN...' })).toBeDisabled();
  });

  it('calls input change, navigation, and submit callbacks', async () => {
    const user = userEvent.setup();
    const onEmailChange = mock();
    const onPasswordChange = mock();
    const onSubmit = mock((e) => e.preventDefault());
    const onSwitchToRegister = mock();
    const onBackToAuction = mock();
    const onSwitchToForgotPassword = mock();

    renderLogin({
      email: 'ana@feup.pt',
      password: 'password123',
      onEmailChange,
      onPasswordChange,
      onSubmit,
      onSwitchToRegister,
      onBackToAuction,
      onSwitchToForgotPassword,
    });

    await user.type(screen.getByLabelText('Email'), 'a');
    expect(onEmailChange).toHaveBeenCalled();

    await user.type(screen.getByLabelText('Password'), 'x');
    expect(onPasswordChange).toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Forgot password?' }));
    expect(onSwitchToForgotPassword).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: '← Back to auction' }));
    expect(onBackToAuction).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Create account' }));
    expect(onSwitchToRegister).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'LOGIN' }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
});

describe('ForgotPassword', () => {
  it('sends the email and shows the server confirmation message', async () => {
    const user = userEvent.setup();
    let sentBody = '';
    globalThis.fetch = mock(async (_url, init) => {
      sentBody = String(init?.body ?? '');
      return new Response(JSON.stringify({ message: 'If the email exists, a reset link has been sent.' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as unknown as typeof fetch;

    render(<ForgotPassword onBackToLogin={mock()} />);

    await user.type(screen.getByLabelText('Email'), 'ana@feup.pt');
    await user.click(screen.getByRole('button', { name: 'SEND RESET LINK' }));

    expect(await screen.findByRole('status')).toHaveTextContent(
      'If the email exists, a reset link has been sent.'
    );
    expect(JSON.parse(sentBody)).toEqual({ email: 'ana@feup.pt' });
  });

  it('shows an error alert when the request fails and supports going back to login', async () => {
    const user = userEvent.setup();
    const onBackToLogin = mock();
    globalThis.fetch = mock(async () =>
      new Response(JSON.stringify({ error: 'Rate limit exceeded' }), {
        status: 429,
        headers: { 'Content-Type': 'application/json' },
      })
    ) as unknown as typeof fetch;

    render(<ForgotPassword onBackToLogin={onBackToLogin} />);

    await user.type(screen.getByLabelText('Email'), 'ana@feup.pt');
    await user.click(screen.getByRole('button', { name: 'SEND RESET LINK' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Rate limit exceeded');

    await user.click(screen.getByRole('button', { name: '← Back to Login' }));
    expect(onBackToLogin).toHaveBeenCalledTimes(1);
  });
});

describe('ResetPassword', () => {
  it('shows an error when the reset token is missing', async () => {
    const user = userEvent.setup();
    const onBackToLogin = mock();

    render(<ResetPassword token="" onSuccessfulReset={mock()} onBackToLogin={onBackToLogin} />);

    expect(screen.getByRole('alert')).toHaveTextContent('Invalid or missing reset token in URL.');
    await user.click(screen.getByRole('button', { name: '← Back to login' }));
    expect(onBackToLogin).toHaveBeenCalledTimes(1);
  });

  it('validates password match and minimum length before calling the API', async () => {
    const user = userEvent.setup();
    const fetchMock = mock();
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    render(<ResetPassword token="reset-tok" onSuccessfulReset={mock()} onBackToLogin={mock()} />);

    await user.type(screen.getByLabelText('New Password'), 'password123');
    await user.type(screen.getByLabelText('Confirm Password'), 'different123');
    await user.click(screen.getByRole('button', { name: 'UPDATE PASSWORD' }));

    expect(screen.getByRole('alert')).toHaveTextContent('Passwords do not match.');
    expect(fetchMock).not.toHaveBeenCalled();

    await user.clear(screen.getByLabelText('New Password'));
    await user.clear(screen.getByLabelText('Confirm Password'));
    await user.type(screen.getByLabelText('New Password'), 'short');
    await user.type(screen.getByLabelText('Confirm Password'), 'short');
    await user.click(screen.getByRole('button', { name: 'UPDATE PASSWORD' }));

    expect(screen.getByRole('alert')).toHaveTextContent('Password must be at least 8 characters long.');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('submits the new password, shows status, and calls onSuccessfulReset', async () => {
    const user = userEvent.setup();
    const onSuccessfulReset = mock();
    const originalSetTimeout = globalThis.setTimeout;
    let scheduledRedirect: (() => void) | undefined;

    globalThis.setTimeout = ((fn: TimerHandler, delay?: number, ...args: unknown[]) => {
      if (delay === 2000 && typeof fn === 'function') {
        scheduledRedirect = () => fn(...args);
        return 0 as unknown as ReturnType<typeof setTimeout>;
      }
      return originalSetTimeout(fn, delay, ...args);
    }) as typeof setTimeout;

    let sentBody = '';
    globalThis.fetch = mock(async (_url, init) => {
      sentBody = String(init?.body ?? '');
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as unknown as typeof fetch;

    try {
      render(<ResetPassword token="reset-tok" onSuccessfulReset={onSuccessfulReset} onBackToLogin={mock()} />);

      await user.type(screen.getByLabelText('New Password'), 'newpassword123');
      await user.type(screen.getByLabelText('Confirm Password'), 'newpassword123');
      await user.click(screen.getByRole('button', { name: 'UPDATE PASSWORD' }));

      expect(await screen.findByRole('status')).toHaveTextContent(
        'Password successfully reset! Redirecting to login...'
      );
      expect(JSON.parse(sentBody)).toEqual({ token: 'reset-tok', newPassword: 'newpassword123' });

      scheduledRedirect?.();
      expect(onSuccessfulReset).toHaveBeenCalledTimes(1);
    } finally {
      globalThis.setTimeout = originalSetTimeout;
    }
  });

  it('shows server error when reset fails', async () => {
    const user = userEvent.setup();
    globalThis.fetch = mock(async () =>
      new Response(JSON.stringify({ error: 'Token expired' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      })
    ) as unknown as typeof fetch;

    render(<ResetPassword token="expired-tok" onSuccessfulReset={mock()} onBackToLogin={mock()} />);

    await user.type(screen.getByLabelText('New Password'), 'newpassword123');
    await user.type(screen.getByLabelText('Confirm Password'), 'newpassword123');
    await user.click(screen.getByRole('button', { name: 'UPDATE PASSWORD' }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Token expired');
    });
  });
});

describe('EmailGate', () => {
  it('updates email input and submits the form', async () => {
    const user = userEvent.setup();
    const onEmailInputChange = mock();
    const onSubmit = mock((e) => e.preventDefault());

    render(<EmailGate emailInput="bidder@feup.pt" onEmailInputChange={onEmailInputChange} onSubmit={onSubmit} />);

    expect(screen.getByRole('heading', { name: 'Join the auction' })).toBeInTheDocument();
    const input = screen.getByPlaceholderText('you@example.com');
    await user.type(input, 'x');
    expect(onEmailInputChange).toHaveBeenCalled();

    fireEvent.submit(input.closest('form')!);
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
});
