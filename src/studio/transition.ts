import { flushSync } from 'react-dom';
export function changeScene(reduced:boolean, apply:()=>void) {
  if(reduced || matchMedia('(prefers-reduced-motion: reduce)').matches || !document.startViewTransition){apply();return;}
  document.startViewTransition(()=>flushSync(apply));
}
