import { Button } from './Button';
import { EmptyState } from './EmptyState';

/** A bordered "couldn't load" block with Try again. */
export function LoadError({ title, onRetry, retrying }: { title: string; onRetry: () => void; retrying?: boolean }) {
  return (
    <div className="rounded-md border border-line bg-card">
      <EmptyState
        icon="flag"
        title={title}
        action={
          <Button variant="secondary" onClick={onRetry} loading={retrying}>
            Try again
          </Button>
        }
      >
        Check your connection, then try again.
      </EmptyState>
    </div>
  );
}
