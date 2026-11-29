let engine;
export async function readPhoto(canvas) {
  engine ||= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src =
      "https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/tesseract.min.js";
    script.onload = () => resolve(window.Tesseract);
    script.onerror = () =>
      reject(Error("Photo scanning is unavailable. Paste or type your list."));
    document.head.append(script);
  }).catch((error) => {
    engine = null;
    throw error;
  });
  const tesseract = await engine;
  const worker = await tesseract.createWorker("eng");
  try {
    const { data } = await worker.recognize(canvas);
    if (!data.text.trim())
      throw Error("No readable text found. Try a clearer image.");
    return data.text;
  } finally {
    await worker.terminate();
  }
}
