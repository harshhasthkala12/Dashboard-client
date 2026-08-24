const PRODUCT_ID_CHARACTERS =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

export function generateProductId() {
  const values = new Uint32Array(10);
  crypto.getRandomValues(values);
  return Array.from(
    values,
    (value) => PRODUCT_ID_CHARACTERS[value % PRODUCT_ID_CHARACTERS.length],
  ).join("");
}

export function getFirebaseImagePath(url: string) {
  try {
    const encodedPath = new URL(url).pathname.match(/\/o\/([^?]+)/)?.[1];
    const path = encodedPath ? decodeURIComponent(encodedPath) : null;
    return path && /^product_images\/[A-Za-z0-9]{10}\/(?!.*\.\.).+[^/]$/.test(path)
      ? path
      : null;
  } catch {
    return null;
  }
}
