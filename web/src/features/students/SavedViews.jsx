import { useState } from 'react';
import { Button } from '../../design/components/Button.jsx';
import { Field } from '../../design/components/Field.jsx';
import { Modal } from '../../design/components/Modal.jsx';
import { cx } from '../../design/cx.js';
import { filtersForView, loadViews, matchesView, presetViews, storeViews, viewFromFilters } from './savedViews.js';
import styles from './SavedViews.module.css';

export function SavedViews({ user, filters, update }) {
  const [custom, setCustom] = useState(() => loadViews(user.id));
  const [naming, setNaming] = useState(false);
  const presets = presetViews(user.role === 'admin');
  const views = [...presets, ...custom];
  const unsaved = !views.some((view) => matchesView(filters, view));

  function save(next) {
    setCustom(next);
    storeViews(user.id, next);
  }

  function handleSubmit(event) {
    event.preventDefault();
    const name = new FormData(event.currentTarget).get('name').trim();
    if (!name) return;
    save([...custom, { id: `view-${Date.now()}`, name, filters: viewFromFilters(filters) }]);
    setNaming(false);
  }

  return (
    <nav className={styles.views} aria-label="Saved views">
      {views.map((view) => {
        const active = matchesView(filters, view);
        const isCustom = !presets.includes(view);
        return (
          <span key={view.id} className={cx(styles.view, active && styles.active)}>
            <button type="button" className={styles.apply} aria-current={active || undefined} onClick={() => update(filtersForView(view), { replace: false })}>
              {view.name}
            </button>
            {isCustom && (
              <button
                type="button"
                className={styles.remove}
                aria-label={`Remove saved view ${view.name}`}
                onClick={() => save(custom.filter((item) => item.id !== view.id))}
              >
                ×
              </button>
            )}
          </span>
        );
      })}
      {unsaved && (
        <button type="button" className={styles.save} onClick={() => setNaming(true)}>
          + Save view
        </button>
      )}

      <Modal open={naming} onClose={() => setNaming(false)} title="Save this view">
        <form onSubmit={handleSubmit} className={styles.form}>
          <Field label="Name" name="name" required maxLength={40} autoComplete="off" autoFocus />
          <p className={styles.hint}>Saves the current filters and sort in this browser.</p>
          <div className={styles.formActions}>
            <Button variant="secondary" onClick={() => setNaming(false)}>
              Cancel
            </Button>
            <Button type="submit">Save view</Button>
          </div>
        </form>
      </Modal>
    </nav>
  );
}
