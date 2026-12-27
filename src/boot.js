// Paints the loading screen first, then pulls in the game.
const frame = () => new Promise(done => { requestAnimationFrame(done); setTimeout(done, 100); });
await frame();
await frame();
try {
  window.boot.step(25, 'Downloading the city');
  await import('./main.js');
} catch (error) {
  console.error(error);
  window.boot.fail();
}
