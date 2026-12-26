import styles from './AuthForm.module.css';

export function AuthAlert({ variant = 'error', message }) {
  if (!message) {
    return null;
  }
  const variantClass = variant === 'info' ? styles.alertInfo : styles.alertError;
  return (
    <div
      className={`${styles.alert} ${variantClass}`}
      role={variant === 'error' ? 'alert' : 'status'}
    >
      {message}
    </div>
  );
}

export function AuthField({
  id,
  name,
  label,
  type = 'text',
  value,
  onChange,
  onBlur,
  placeholder,
  autoComplete,
  error = '',
  hint = '',
  disabled = false,
  required = true,
}) {
  const errorId = error ? `${id}-error` : '';
  const hintId = !error && hint ? `${id}-hint` : '';
  const describedBy = errorId || hintId || undefined;

  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        name={name}
        type={type}
        value={value}
        onChange={onChange}
        onBlur={onBlur}
        placeholder={placeholder}
        autoComplete={autoComplete}
        disabled={disabled}
        required={required}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        className={`${styles.input} ${error ? styles.inputError : ''}`}
      />
      {error ? (
        <p id={errorId} className={styles.errorText} role="alert">
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className={styles.hint}>
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function PasswordChecklist({ id, checks }) {
  return (
    <ul id={id} className={styles.checklist} aria-label="Password requirements">
      <li className={checks.length ? styles.checkMet : styles.checkUnmet}>
        {checks.length ? '✓' : '○'} 8–72 characters
      </li>
      <li className={checks.uppercase ? styles.checkMet : styles.checkUnmet}>
        {checks.uppercase ? '✓' : '○'} One uppercase letter
      </li>
      <li className={checks.lowercase ? styles.checkMet : styles.checkUnmet}>
        {checks.lowercase ? '✓' : '○'} One lowercase letter
      </li>
      <li className={checks.number ? styles.checkMet : styles.checkUnmet}>
        {checks.number ? '✓' : '○'} One number
      </li>
    </ul>
  );
}

export default function AuthForm({ onSubmit, isSubmitting, submitLabel, loadingLabel, children }) {
  return (
    <form className={styles.form} onSubmit={onSubmit} noValidate>
      {children}
      <button
        type="submit"
        className={styles.submitButton}
        disabled={isSubmitting}
        aria-busy={isSubmitting}
      >
        {isSubmitting ? (
          <>
            <span className={styles.buttonSpinner} aria-hidden="true" />
            {loadingLabel}
          </>
        ) : (
          submitLabel
        )}
      </button>
    </form>
  );
}
