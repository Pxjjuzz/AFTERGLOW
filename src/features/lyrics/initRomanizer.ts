import runtimeURL from '../../../node_modules/@budhash/gomanize/dist/wasm_exec.js?url';
import wasmURL from '../../../node_modules/@budhash/gomanize/dist/gomanize.wasm?url';
import { setHindiRomanizer } from './romanizeHindi';

type HindiRuntime = {
  Go: new () => { importObject: WebAssembly.Imports; run(instance: WebAssembly.Instance): Promise<void> };
  gomanizeTranslit: (text: string, options: Record<string, boolean>) => string;
};

/** Load bundled assets once, before any lyrics are parsed in this renderer. */
export async function initRomanizer(): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = runtimeURL;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Hindi romanization runtime could not load.'));
    document.head.append(script);
  });
  const runtime = globalThis as unknown as HindiRuntime;
  const go = new runtime.Go();
  const response = await fetch(wasmURL);
  if (!response.ok) throw new Error('Hindi romanization data could not load.');
  const { instance } = await WebAssembly.instantiate(await response.arrayBuffer(), go.importObject);
  void go.run(instance);
  if (typeof runtime.gomanizeTranslit !== 'function') throw new Error('Hindi romanization could not start.');
  setHindiRomanizer({ translit: text => runtime.gomanizeTranslit(text, {}) });
}
