/* Saving a built file, and reading the ones shipped with the extension. */

/** Saves `content` as a download called `name`. */
export function downloadFile(name, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function fetchOk(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path} not found (${response.status})`);
  return response;
}

/** A shipped file as a data: URL. */
export async function fetchDataUrl(path) {
  const blob = await (await fetchOk(path)).blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
