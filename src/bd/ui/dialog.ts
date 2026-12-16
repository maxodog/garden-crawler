import { esc } from './state';
import { refocus, tagFocusables, applyCursor } from './focus';

/** Diálogo propio (reemplaza a confirm()): navegable con teclado y táctil. Esc = no. */
export function ask(text: string, yes = 'Sí', no = 'No'): Promise<boolean> {
  return new Promise((res) => {
    const ov = document.createElement('div');
    ov.className = 'sheet dialog-ov';
    ov.innerHTML = `<div class="panel dialog" role="dialog" aria-modal="true"><p>${esc(text)}</p>
      <div class="row"><button class="btn alt" data-dlg="no">${esc(no)}</button><button class="btn" data-dlg="yes">${esc(yes)}</button></div></div>`;
    const done = (v: boolean) => {
      ov.remove();
      tagFocusables();
      applyCursor();
      res(v);
    };
    ov.querySelector<HTMLElement>('[data-dlg="no"]')!.onclick = () => done(false);
    ov.querySelector<HTMLElement>('[data-dlg="yes"]')!.onclick = () => done(true);
    document.body.appendChild(ov);
    refocus();
  });
}
