'use client';

import { signIn } from 'next-auth/react';

export default function SignIn() {
  return (
    <div className="container" style={{ maxWidth: '500px', marginTop: '4rem', textAlign: 'center' }}>
      <div className="card">
        <h1>AppMap Mission Control</h1>
        <p style={{ margin: '1rem 0', color: '#666' }}>
          Repo-centric software map for agent-speed teams
        </p>
        <button
          onClick={() => signIn('github', { callbackUrl: '/' })}
          className="btn"
          style={{ marginTop: '1rem', width: '100%' }}
        >
          Sign in with GitHub
        </button>
      </div>
    </div>
  );
}
