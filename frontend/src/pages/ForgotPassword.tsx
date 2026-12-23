import { FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, errorText } from '../services/api';

type Step = 'email' | 'otp' | 'password';

export default function ForgotPassword() {
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const go = useNavigate();

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      if (step === 'email') {
        const r = await api.post('/auth/forgot-password', { email });
        setMessage(r.data.message);
        setStep('otp');
        setCooldown(60);
        const started = Date.now();
        const tick = () => {
          const left = Math.max(0, 60 - Math.floor((Date.now() - started) / 1000));
          setCooldown(left);
          if (left > 0) window.setTimeout(tick, 1000);
        };
        window.setTimeout(tick, 1000);
      } else if (step === 'otp') {
        const r = await api.post('/auth/forgot-password/verify', { email, otp });
        setResetToken(r.data.resetToken);
        setStep('password');
        setMessage('Email verified. Choose a new password.');
      } else {
        if (password !== confirmPassword) {
          setError('Passwords do not match.');
          return;
        }
        const r = await api.post('/auth/forgot-password/reset', {
          email, resetToken, password, confirmPassword
        });
        setMessage(r.data.message);
        go('/login', { state: { resetSuccess: true } });
      }
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    if (busy || cooldown > 0) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const r = await api.post('/auth/forgot-password/resend', { email });
      setMessage(r.data.message);
      setCooldown(60);
      const started = Date.now();
      const tick = () => {
        const left = Math.max(0, 60 - Math.floor((Date.now() - started) / 1000));
        setCooldown(left);
        if (left > 0) window.setTimeout(tick, 1000);
      };
      window.setTimeout(tick, 1000);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel reset-panel">
      <div className="reset-mark" aria-hidden="true">💧</div>
      <p className="reset-eyebrow">JALSANKALP ACCOUNT SECURITY</p>
      <h1>Forgot password?</h1>
      <p className="reset-intro">
        {step === 'email' && 'Enter the email address associated with your account. We will send a verification code if an account is found.'}
        {step === 'otp' && `Enter the six-digit code sent to ${email}. The code expires in five minutes.`}
        {step === 'password' && 'Your email is verified. Create a strong new password for your account.'}
      </p>

      <div className="reset-steps" aria-label="Password reset progress">
        {(['email', 'otp', 'password'] as Step[]).map((item, index) => (
          <div className={`reset-step ${step === item ? 'active' : ''} ${(['email', 'otp', 'password'].indexOf(step) > index) ? 'complete' : ''}`} key={item}>
            <span>{index + 1}</span><small>{['Email', 'Verify', 'Reset'][index]}</small>
          </div>
        ))}
      </div>

      <form onSubmit={submit}>
        {step === 'email' && (
          <label>Registered email address
            <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" required maxLength={150}/>
          </label>
        )}
        {step === 'otp' && (
          <label>Six-digit OTP
            <input className="otp-input" type="text" inputMode="numeric" autoComplete="one-time-code" value={otp} onChange={e => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="000000" pattern="[0-9]{6}" maxLength={6} required/>
          </label>
        )}
        {step === 'password' && <>
          <label>New password
            <input type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="new-password" minLength={8} maxLength={128} required/>
          </label>
          <label>Confirm new password
            <input type="password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} autoComplete="new-password" minLength={8} maxLength={128} required/>
          </label>
          <p className="reset-hint">Use at least 8 characters.</p>
        </>}

        {message && <p className="reset-success" role="status">{message}</p>}
        {error && <p className="error" role="alert">{error}</p>}

        <button className="reset-submit" disabled={busy || (step === 'otp' && otp.length !== 6)}>
          {busy ? 'Please wait…' : step === 'email' ? 'Send OTP' : step === 'otp' ? 'Verify OTP' : 'Reset password'}
        </button>
      </form>

      {step === 'otp' && (
        <p className="reset-resend">
          Didn't receive the code?{' '}
          <button type="button" className="reset-link-button" onClick={resend} disabled={busy || cooldown > 0}>
            {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend OTP'}
          </button>
        </p>
      )}
      <p className="reset-back"><Link to="/login">← Back to Login</Link></p>
    </section>
  );
}
