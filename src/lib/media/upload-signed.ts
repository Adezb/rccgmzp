export interface SignedUploadOptions {
  signedUrl: string;
  file: File;
  contentType?: string;
  cacheControl?: string;
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
}

/**
 * Uploads a File directly to a Supabase Storage signed upload URL via XMLHttpRequest
 * matching `@supabase/storage-js` `uploadToSignedUrl` (`FormData` + `PUT` + `x-upsert: false`)
 * so large uploads bypass Vercel's 4.5 MB limit with live progress tracking and zero CORS issues.
 */
export function uploadFileToSignedUrl({
  signedUrl,
  file,
  contentType,
  cacheControl = "3600",
  onProgress,
  signal,
}: SignedUploadOptions): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", signedUrl, true);
    xhr.setRequestHeader("x-upsert", "false");

    const uploadFile =
      contentType && file.type !== contentType
        ? new File([file], file.name, { type: contentType })
        : file;

    const formData = new FormData();
    formData.append("cacheControl", cacheControl);
    formData.append("", uploadFile);

    const handleAbortSignal = () => {
      xhr.abort();
    };

    if (signal) {
      if (signal.aborted) {
        reject(new Error("Upload cancelled."));
        return;
      }
      signal.addEventListener("abort", handleAbortSignal, { once: true });
    }

    const cleanupSignal = () => {
      if (signal) {
        signal.removeEventListener("abort", handleAbortSignal);
      }
    };

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0 && onProgress) {
        const pct = Math.min(100, Math.round((event.loaded / event.total) * 100));
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      cleanupSignal();
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(100);
        resolve();
        return;
      }

      let message = `Upload failed (HTTP ${xhr.status}).`;
      try {
        const parsed = JSON.parse(xhr.responseText) as {
          message?: string;
          error?: string;
        };
        if (parsed.message) message = parsed.message;
        else if (parsed.error) message = parsed.error;
      } catch {
        // Keep HTTP fallback message.
      }
      reject(new Error(message));
    };

    xhr.onerror = () => {
      cleanupSignal();
      reject(new Error("Network error while uploading file to storage."));
    };

    xhr.onabort = () => {
      cleanupSignal();
      reject(new Error("Upload cancelled."));
    };

    xhr.send(formData);
  });
}
