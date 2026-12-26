import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import AuthLayout from '../layouts/AuthLayout.jsx';
import AuthForm, { AuthAlert, AuthField, PasswordChecklist } from '../components/auth/AuthForm.jsx';
import PasswordInput from '../components/auth/PasswordInput.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { getPasswordChecks, validateSignupForm } from '../utils/authValidation.js';

export default function Signup() {
  const navigate = useNavigate();
  const location = useLocation();
  const { register } = useAuth();

  const [values, setValues] = useState({
    name: '',
    username: '',
    email: '',
    password: '',
    confirmPassword: '',
  });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const passwordChecks = getPasswordChecks(values.password);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setValues((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: '' }));
    }
    if (formError) {
      setFormError('');
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isSubmitting) {
      return;
    }

    const validationErrors = validateSignupForm(values);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      setFormError('');
      return;
    }

    setErrors({});
    setFormError('');
    setIsSubmitting(true);

    const result = await register({
      name: values.name,
      username: values.username,
      email: values.email,
      password: values.password,
    });
    setIsSubmitting(false);

    if (result.ok) {
      navigate('/', { replace: true });
      return;
    }

    if (result.duplicate) {
      return;
    }

    const apiErr = result.error;
    if (apiErr?.code === 'DUPLICATE_EMAIL') {
      setErrors({ email: apiErr.message });
      setFormError(apiErr.message);
      return;
    }
    if (apiErr?.code === 'DUPLICATE_USERNAME') {
      setErrors({ username: apiErr.message });
      setFormError(apiErr.message);
      return;
    }
    if (Array.isArray(apiErr?.details) && apiErr.details.length > 0) {
      const fieldErrors = {};
      for (const detail of apiErr.details) {
        if (detail.field && detail.message) {
          fieldErrors[detail.field] = detail.message;
        }
      }
      setErrors(fieldErrors);
    }
    setFormError(apiErr?.message || 'Unable to create account.');
  };

  return (
    <AuthLayout
      title="Create your Postearn account"
      subtitle="Join the community in under a minute."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" state={location.state}>
            Log in
          </Link>
        </>
      }
    >
      <AuthForm
        onSubmit={handleSubmit}
        isSubmitting={isSubmitting}
        submitLabel="Create Account"
        loadingLabel="Creating account..."
      >
        <AuthAlert variant="error" message={formError} />

        <AuthField
          id="signup-name"
          name="name"
          label="Full name"
          type="text"
          value={values.name}
          onChange={handleChange}
          placeholder="Aarav Sharma"
          autoComplete="name"
          error={errors.name}
          disabled={isSubmitting}
        />

        <AuthField
          id="signup-username"
          name="username"
          label="Username"
          type="text"
          value={values.username}
          onChange={handleChange}
          placeholder="aarav_sharma"
          autoComplete="username"
          hint="3–30 chars: lowercase letters, numbers, and underscores."
          error={errors.username}
          disabled={isSubmitting}
        />

        <AuthField
          id="signup-email"
          name="email"
          label="Email"
          type="email"
          value={values.email}
          onChange={handleChange}
          placeholder="aarav@example.com"
          autoComplete="email"
          error={errors.email}
          disabled={isSubmitting}
        />

        <PasswordInput
          id="signup-password"
          name="password"
          label="Password"
          value={values.password}
          onChange={handleChange}
          placeholder="Create a strong password"
          autoComplete="new-password"
          error={errors.password}
          disabled={isSubmitting}
          describedBy="signup-password-rules"
        />
        <PasswordChecklist id="signup-password-rules" checks={passwordChecks} />

        <PasswordInput
          id="signup-confirm-password"
          name="confirmPassword"
          label="Confirm password"
          value={values.confirmPassword}
          onChange={handleChange}
          placeholder="Re-enter your password"
          autoComplete="new-password"
          error={errors.confirmPassword}
          disabled={isSubmitting}
        />
      </AuthForm>
    </AuthLayout>
  );
}
