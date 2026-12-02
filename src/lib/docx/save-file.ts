type SaveAsFn = (data: Blob | string, filename?: string) => void;

/**
 * Safely invokes `file-saver` across CommonJS/ESM/Webpack dynamic import shapes.
 */
export async function saveBlobWithFileSaver(
  blob: Blob,
  fileName: string
): Promise<void> {
  const mod = (await import("file-saver")) as unknown as {
    saveAs?: SaveAsFn;
    default?: SaveAsFn | { saveAs?: SaveAsFn };
  };

  const saveAsFn: SaveAsFn | null =
    typeof mod.saveAs === "function"
      ? mod.saveAs
      : typeof mod.default === "function"
        ? mod.default
        : mod.default && typeof mod.default.saveAs === "function"
          ? mod.default.saveAs
          : null;

  if (saveAsFn) {
    saveAsFn(blob, fileName);
    return;
  }

  // Fallback anchor download (should never be hit since file-saver exports default)
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
