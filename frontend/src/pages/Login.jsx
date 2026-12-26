import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import AuthLayout from '../layouts/AuthLayout.jsx';
import AuthForm, { AuthAlert, AuthField } from '../components/auth/AuthForm.jsx';
import PasswordInput from '../components/auth/PasswordInput.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { validateLoginForm } from '../utils/authValidation.js';

const getRedirectTarget = (state) => {
  const from = state?.from;
  if (!from || typeof from.pathname !== 'string') {
    return '/';
  }
  const target = `${from.pathname}${from.search || ''}${from.hash || ''}`;
  if (!target.startsWith('/') || target.startsWith('//') || target === '/login' || target === '/signup') {
    return '/';
  }
  return target;
};

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login, sessionNotice, clearSessionNotice } = useAuth();

  const [values, setValues] = useState({ identifier: '', password: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setValues((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: '' }));
    }
    if (formError) {
      setFormError('');
    }
    if (sessionNotice) {
      clearSessionNotice();
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isSubmitting) {
      return;
    }

    const validationErrors = validateLoginForm(values);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      setFormError('');
      return;
    }

    setErrors({});
    setFormError('');
    setIsSubmitting(true);

    const result = await login(values);
    setIsSubmitting(false);

    if (result.ok) {
      navigate(getRedirectTarget(location.state), { replace: true });
      return;
    }

    if (!result.duplicate) {
      setFormError(result.error?.message || 'Invalid credentials.');
    }
  };

  return (
    <AuthLayout
      title="Log in to Postearn"
      subtitle="Welcome back. Enter your details to continue."
      footer={
        <>
          Don&apos;t have an account?{' '}
          <Link to="/signup" state={location.state}>
            Sign up
          </Link>
        </>
      }
    >
      <AuthForm
        onSubmit={handleSubmit}
        isSubmitting={isSubmitting}
        submitLabel="Log In"
        loadingLabel="Logging in..."
      >
        <AuthAlert variant="info" message={!formError ? sessionNotice : ''} />
        <AuthAlert variant="error" message={formError} />

        <AuthField
          id="login-identifier"
          name="identifier"
          label="Email or username"
          type="text"
          value={values.identifier}
          onChange={handleChange}
          placeholder="you@example.com or username"
          autoComplete="username"
          error={errors.identifier}
          disabled={isSubmitting}
        />

        <PasswordInput
          id="login-password"
          name="password"
          label="Password"
          value={values.password}
          onChange={handleChange}
          placeholder="Enter your password"
          autoComplete="current-password"
          error={errors.password}
          disabled={isSubmitting}
        />
      </AuthForm>
    </AuthLayout>
  );
}
