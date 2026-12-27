'use client';

import { useState, useTransition } from 'react';
import { ArrowLeft, ArrowRight, LoaderCircle, Mail } from 'lucide-react';
import { requestCode, verifyCode } from '@/app/actions';

export function LoginForm({ enabled }: { enabled: boolean }) {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState('');
  const [code, setCode] = useState('');
  const [feedback, setFeedback] = useState({ message: '', error: false });
  const [pending, transition] = useTransition();

  function send(resend = false) {
    setFeedback({ message: '', error: false });
    transition(async () => {
      const result = await requestCode(resend ? sent : email);
      if (result.error) setFeedback({ message: result.error, error: true });
      else if (result.email) {
        setSent(result.email);
        setCode('');
        if (resend) setFeedback({ message: 'A new code is on its way.', error: false });
      }
    });
  }

  return (
    <form
      className="form-stack"
      onSubmit={(event) => {
        event.preventDefault();
        if (!sent) send();
        else {
          setFeedback({ message: '', error: false });
          transition(async () => {
            const result = await verifyCode(sent, code.trim());
            if (result.error) setFeedback({ message: result.error, error: true });
          });
        }
      }}
    >
      {sent ? (
        <>
          <label htmlFor="otp">Sign-in code</label>
          <p className="muted compact">
            We sent a code to <strong>{sent}</strong>.
          </p>
          <input
            key="code"
            id="otp"
            required
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6,10}"
            maxLength={10}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            placeholder="Enter your code"
          />
        </>
      ) : (
        <>
          <label htmlFor="email">Email address</label>
          <div className="input-icon">
            <Mail size={18} />
            <input
              key="email"
              id="email"
              type="email"
              required
              autoComplete="email"
              maxLength={254}
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
        </>
      )}
      {feedback.message && (
        <p
          role={feedback.error ? 'alert' : 'status'}
          className={feedback.error ? 'inline-error' : 'muted compact'}
        >
          {feedback.message}
        </p>
      )}
      <button className="button button-primary" disabled={!enabled || pending}>
        {pending ? <LoaderCircle className="spin" size={17} /> : null}
        {sent ? 'Verify and sign in' : 'Email me a code'}
        <ArrowRight size={17} />
      </button>
      {sent && (
        <div className="login-links">
          <button
            type="button"
            className="text-button"
            disabled={pending}
            onClick={() => {
              setSent('');
              setFeedback({ message: '', error: false });
            }}
          >
            <ArrowLeft size={15} /> Change email
          </button>
          <button
            type="button"
            className="text-button"
            disabled={pending}
            onClick={() => send(true)}
          >
            Resend code
          </button>
        </div>
      )}
    </form>
  );
}
