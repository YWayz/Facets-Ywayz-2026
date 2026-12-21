/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{html,ts}'],
  corePlugins: {
    // Disabled for the duration of the redesign:
    // - `container` collides with Bootstrap's own `.container` utility, which
    //   is still used throughout not-yet-migrated screens (see styles.scss).
    // - `preflight` (Tailwind's browser-default reset) is left off so screens
    //   that still rely on Bootstrap/legacy markup aren't hit by a second,
    //   unrelated reset on top of losing Bootstrap's own styling.
    // Re-enable both once a given module's Bootstrap markup has been fully
    // replaced during its redesign phase.
    preflight: false,
    container: false,
  },
  theme: {
    extend: {
      colors: {
        bg: {
          primary: 'var(--color-bg-primary)',
          secondary: 'var(--color-bg-secondary)',
          card: 'var(--color-bg-card)',
          surface: 'var(--color-bg-surface)',
        },
        border: {
          DEFAULT: 'var(--color-border)',
          mid: 'var(--color-border-mid)',
        },
        text: {
          primary: 'var(--color-text-primary)',
          secondary: 'var(--color-text-secondary)',
          disabled: 'var(--color-text-disabled)',
        },
        gold: {
          DEFAULT: 'var(--color-gold)',
          hover: 'var(--color-gold-hover)',
          pale: 'var(--color-gold-pale)',
          border: 'var(--color-gold-border)',
          'border-mid': 'var(--color-gold-border-mid)',
        },
        success: {
          DEFAULT: 'var(--color-success)',
          bg: 'var(--color-success-bg)',
          border: 'var(--color-success-border)',
        },
        warning: {
          DEFAULT: 'var(--color-warning)',
          bg: 'var(--color-warning-bg)',
          border: 'var(--color-warning-border)',
        },
        error: {
          DEFAULT: 'var(--color-error)',
          bg: 'var(--color-error-bg)',
          border: 'var(--color-error-border)',
        },
        info: {
          DEFAULT: 'var(--color-info)',
          bg: 'var(--color-info-bg)',
          border: 'var(--color-info-border)',
        },
        // Not part of the given token set — see the note in tokens.scss.
        muted: {
          DEFAULT: 'var(--color-muted)',
          bg: 'var(--color-muted-bg)',
          border: 'var(--color-muted-border)',
        },
      },
      fontFamily: {
        display: 'var(--font-display)',
        body: 'var(--font-body)',
        mono: 'var(--font-mono)',
      },
      borderRadius: {
        sm: 'var(--radius-sm)',
        md: 'var(--radius-md)',
        lg: 'var(--radius-lg)',
      },
      boxShadow: {
        elevated: 'var(--shadow-elevated)',
      },
      transitionDuration: {
        base: '200ms',
      },
    },
  },
  plugins: [],
};
