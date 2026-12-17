/*
 * Звуковий сигнал буса: два короткі «ту-ту», синтезовані через Web Audio.
 * AudioContext створюється при першому натисканні (браузери забороняють звук до дії гравця).
 */

export function createHorn() {
  let audio = null;
  return function playHorn() {
    if (!window.AudioContext) return;
    audio ??= new AudioContext();
    if (audio.state === "suspended") audio.resume();
    for (const delay of [0, 0.18]) {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      const start = audio.currentTime + delay;
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(381, start);
      osc.frequency.exponentialRampToValueAtTime(177, start + 0.18);
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.068, start + 0.022);
      gain.gain.exponentialRampToValueAtTime(1e-4, start + 0.219);
      osc.connect(gain);
      gain.connect(audio.destination);
      osc.start(start);
      osc.stop(start + 0.24);
    }
  };
}
