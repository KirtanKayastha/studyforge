import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { BookOpen, LockKeyhole } from 'lucide-react';
import { Brand } from '@/components/brand';
import { LoginForm } from '@/components/login-form';
import { configured } from '@/lib/config';
import { account } from '@/lib/queries';

export const metadata: Metadata = { title: 'Sign in' };

export default async function LoginPage() {
  if (await account()) redirect('/dashboard');
  return (
    <div className="login-layout">
      <section className="login-form-area">
        <Brand />
        <main id="main" className="login-panel">
          <span className="feature-icon green">
            <BookOpen size={23} />
          </span>
          <div className="kicker">YOUR STUDY WORKSPACE</div>
          <h1>Welcome to StudyForge.</h1>
          <p>Enter your email and we’ll send you a one-time sign-in code.</p>
          {!configured && (
            <div className="notice" role="status">
              <strong>Supabase setup required</strong>
              <p>Follow the project README to connect Supabase, then reload this page.</p>
            </div>
          )}
          <LoginForm enabled={configured} />
          <div className="hero-note">
            <LockKeyhole size={15} /> Your study materials are private by default.
          </div>
        </main>
        <p className="login-footer">A little progress goes a long way.</p>
      </section>
      <aside className="login-art">
        <div className="art-grid" />
        <div className="login-art-text">
          <div className="kicker">
            <span className="status-dot" /> ONE STEP AT A TIME
          </div>
          <p>
            Make your
            <br />
            studying <em>stick.</em>
          </p>
          <BookOpen size={82} strokeWidth={1.15} />
        </div>
      </aside>
    </div>
  );
}
