import { useState } from 'react';
import { api } from '../api';
import Brand from '../Brand';

export default function Login({ onLogin }) {
  const [error, setError] = useState('');

  async function submit(e) {
    e.preventDefault();
    try {
      await api('/admin/login', 'POST', Object.fromEntries(new FormData(e.target)));
      onLogin();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <main className="narrow">
      <Brand />
      <h1>Admin login</h1>
      <form className="box" onSubmit={submit}>
        <label>
          Username <input name="username" autoComplete="username" required />
        </label>
        <label>
          Password <input name="password" type="password" autoComplete="current-password" required />
        </label>
        {error && <p className="error">{error}</p>}
        <button>Log in</button>
      </form>
    </main>
  );
}
