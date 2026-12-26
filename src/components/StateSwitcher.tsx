import { Button, Tooltip } from '@fluentui/react-components';
import { setPreviewState } from '../api/previewState';
import type { PreviewDataState } from '../api/types';

const states: PreviewDataState[] = ['data', 'loading', 'empty', 'error'];

export function StateSwitcher() {
  if (!import.meta.env.DEV) return null;
  return (
    <div className="state-switcher" aria-label="Preview data state">
      <span>Preview</span>
      {states.map((state) => (
        <Tooltip key={state} content={`Show ${state} state`} relationship="label">
          <Button size="small" appearance="subtle" onClick={() => { setPreviewState(state); window.location.reload(); }}>
            {state[0].toUpperCase()}{state.slice(1)}
          </Button>
        </Tooltip>
      ))}
    </div>
  );
}
