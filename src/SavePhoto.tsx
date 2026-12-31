import { useEffect, useRef, useState } from "react";
import { canShareFile } from "./capture";

export function SavePhoto({ file, close }: { file: File; close: () => void }) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [sharing, setSharing] = useState(false);
  const panel = useRef<HTMLElement>(null);
  const shareSupported = canShareFile(file);
  useEffect(() => {
    const next = URL.createObjectURL(file);
    setUrl(next);
    panel.current?.focus();
    return () => URL.revokeObjectURL(next);
  }, [file]);

  async function share() {
    setError("");
    setSharing(true);
    try {
      // The PNG is already prepared: share runs directly from this fresh tap.
      await navigator.share({ files: [file] });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError"))
        setError(
          "Sharing is unavailable. Download the PNG or open the image to save it.",
        );
    } finally {
      setSharing(false);
    }
  }

  return (
    <section
      className="save-photo"
      aria-label="Save your photo"
      tabIndex={-1}
      ref={panel}
    >
      <b>Your PNG is ready</b>
      <p>
        {shareSupported
          ? "On iPhone or iPad, tap Share / Save image, then choose Save Image or Save to Files. You can also open the image and press and hold to save it."
          : "If the download didn’t start, tap Download PNG. On iPhone or iPad, you can also open the image and press and hold to save it."}
      </p>
      {url && (
        <>
          <img src={url} alt="Exported photo preview" />
          <div className="cut-row">
            {shareSupported && (
              <button disabled={sharing} onClick={share}>
                Share / Save image
              </button>
            )}
            <a href={url} download={file.name}>
              Download PNG
            </a>
            <a href={url} target="_blank" rel="noopener noreferrer">
              Open image
            </a>
            <button disabled={sharing} onClick={close}>
              Close save options
            </button>
          </div>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
