for (const form of document.querySelectorAll('[data-contact-form]')) {
  const status = form.querySelector('[role="status"]');
  const button = form.querySelector('button[type="submit"]');
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (button.disabled) return;
    button.disabled = true;
    form.setAttribute('aria-busy', 'true');
    status.textContent = form.dataset.sending;
    delete status.dataset.outcome;
    try {
      const response = await fetch(form.action, {
        method: 'POST',
        headers: {'Content-Type': 'application/json', Accept: 'application/json'},
        body: JSON.stringify(Object.fromEntries(new FormData(form))),
        signal: AbortSignal.timeout(16000),
      });
      if (!response.ok || !(await response.json()).ok) throw new Error('Rejected');
      form.reset();
      status.textContent = form.dataset.success;
      status.dataset.outcome = 'success';
    } catch {
      status.textContent = form.dataset.failure;
      status.dataset.outcome = 'error';
    } finally {
      button.disabled = false;
      form.removeAttribute('aria-busy');
    }
  });
}
