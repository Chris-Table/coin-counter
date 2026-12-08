// Lets the app reopen without a connection (see sw.js).
const note = document.getElementById('offline');
const say = (text) => { if (note) note.textContent = text; };

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch((error) => {
    console.error(error);
    say('Offline use is not available in this browser window.');
  });
  navigator.serviceWorker.ready.then(() => say('Saved for offline use on this device.'));
}
