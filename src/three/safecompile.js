// Three's own compileAsync (r160) asks each material's program, every 10 ms, whether the graphics card has made it; if the
// material was disposed meanwhile (a game left for another while its pieces were still being made) it has no program any more,
// the check throws outside any promise (an uncaught «reading 'isReady'») and the promise never ends, so what waits on it (the
// warm-ups' busy marks) waits for ever. The same, with a material that has no program counted as done. Put on every renderer
// that calls compileAsync: the game's (engine.js) and the icons' (icons.js, let go while its programs may still be being made).
export function safeCompileAsync(renderer) {
  if (typeof renderer.compile !== 'function' || !renderer.properties || !renderer.extensions) return;
  const parallel = renderer.extensions.has?.('KHR_parallel_shader_compile') ?? renderer.extensions.get('KHR_parallel_shader_compile') !== null;
  renderer.compileAsync = function (scene, camera, target = null) {
    const left = this.compile(scene, camera, target);
    return new Promise(done => {
      const check = () => {
        left.forEach(m => { const p = renderer.properties.get(m)?.currentProgram; if (!p || p.isReady()) left.delete(m); });
        if (!left.size) return done(scene);
        setTimeout(check, 10);
      };
      if (parallel) check(); else setTimeout(check, 10);
    });
  };
}
