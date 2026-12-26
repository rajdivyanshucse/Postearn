import styles from './AuthLayout.module.css';

function BrandLogo() {
  return (
    <div className={styles.logo}>
      <span className={styles.logoMark} aria-hidden="true">
        P
      </span>
      <span>Postearn</span>
    </div>
  );
}

export default function AuthLayout({ title, subtitle, footer, children }) {
  return (
    <div className={styles.page}>
      <div className={styles.shell}>
        <aside className={styles.brandPanel} aria-label="About Postearn">
          <BrandLogo />
          <h2 className={styles.heroTitle}>Share ideas. Connect with your community.</h2>
          <p className={styles.heroSubtitle}>
            A clean, fast social posting space built for sharing updates, discovering creators, and
            joining conversations.
          </p>
        </aside>

        <main className={styles.card}>
          <div className={styles.mobileBrand}>
            <BrandLogo />
          </div>
          <h1 className={styles.heading}>{title}</h1>
          <p className={styles.subtitle}>{subtitle}</p>
          {children}
          {footer ? <div className={styles.footer}>{footer}</div> : null}
        </main>
      </div>
    </div>
  );
}
