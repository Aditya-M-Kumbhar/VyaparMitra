// Decode the browser's native recording and render the mono WAV required by Azure.
export async function pcmRecording(blob) {
  const Decoder = window.AudioContext || window.webkitAudioContext;
  const Offline =
    window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const context = new Decoder();
  try {
    const source = await context.decodeAudioData(await blob.arrayBuffer());
    const frames = Math.min(400000, Math.ceil(source.duration * 16000));
    if (!frames) throw Error("Empty recording.");
    const offline = new Offline(1, frames, 16000);
    const node = offline.createBufferSource();
    node.buffer = source;
    node.connect(offline.destination);
    node.start();
    const samples = (await offline.startRendering()).getChannelData(0);
    const buffer = new ArrayBuffer(44 + samples.length * 2),
      v = new DataView(buffer);
    function label(at, text) {
      for (let i = 0; i < text.length; i++)
        v.setUint8(at + i, text.charCodeAt(i));
    }
    label(0, "RIFF");
    v.setUint32(4, buffer.byteLength - 8, true);
    label(8, "WAVE");
    label(12, "fmt ");
    v.setUint32(16, 16, true);
    v.setUint16(20, 1, true);
    v.setUint16(22, 1, true);
    v.setUint32(24, 16000, true);
    v.setUint32(28, 32000, true);
    v.setUint16(32, 2, true);
    v.setUint16(34, 16, true);
    label(36, "data");
    v.setUint32(40, samples.length * 2, true);
    samples.forEach((sample, i) => {
      const n = Math.max(-1, Math.min(1, sample));
      v.setInt16(44 + i * 2, n < 0 ? n * 32768 : n * 32767, true);
    });
    return new Blob([buffer], { type: "audio/wav" });
  } finally {
    await context.close();
  }
}
