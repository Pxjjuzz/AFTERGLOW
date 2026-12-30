import emberLens from '@/assets/ember-lens.png';

export function EmberLensMark({ className }: { className?: string }) {
  return (
    <img
      src={emberLens}
      alt=""
      className={className ? `ember-lens-mark ${className}` : 'ember-lens-mark'}
      draggable={false}
      aria-hidden="true"
    />
  );
}
