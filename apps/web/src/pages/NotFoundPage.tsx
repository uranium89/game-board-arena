import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

export function NotFoundPage() {
  const { t } = useTranslation('shell');

  return (
    <section className="card p-6 sm:p-8">
      <p className="font-figures text-3xl text-[var(--color-accent)]">{t('notFound.code')}</p>
      <h1 className="font-display mt-2 text-3xl text-[var(--color-ink)]">{t('notFound.title')}</h1>
      <p className="mt-2 max-w-xl text-base text-[var(--color-ink-2)]">
        {t('notFound.description')}
      </p>
      <div className="mt-6">
        <Link to="/" className="btn btn-primary">
          {t('notFound.backToArena')}
        </Link>
      </div>
    </section>
  );
}
