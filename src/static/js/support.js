// Copy buttons for the crypto addresses.
for (const b of document.querySelectorAll('[data-copy]')) {
  b.hidden = false;
  b.addEventListener('click', async () => {
    const label = b.querySelector('span');
    try { await navigator.clipboard.writeText(b.dataset.copy); label.textContent = 'Copied'; } catch { label.textContent = 'Please mark and copy it'; }
    setTimeout(() => { label.textContent = 'Copy address'; }, 1800);
  });
}
