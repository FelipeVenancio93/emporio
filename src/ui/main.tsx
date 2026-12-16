import { render } from 'preact';
import { signal } from '@preact/signals';

const toques = signal(0);

function Prueba() {
  return (
    <button type="button" onClick={() => (toques.value += 1)}>
      Emporio · base lista · toques: {toques}
    </button>
  );
}

render(<Prueba />, document.getElementById('app')!);
