import { useEffect, useRef, useState } from "react";
import { Box, Typography } from "@mui/material";

interface TurnstileApi {
  render(el: HTMLElement, o: Record<string, unknown>): string;
  remove(id: string): void;
}
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SRC =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
let loading: Promise<TurnstileApi> | undefined;

function load(): Promise<TurnstileApi> {
  loading ??= new Promise<TurnstileApi>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = SRC;
    s.async = true;
    s.onload = () =>
      window.turnstile ? resolve(window.turnstile) : reject(new Error("load"));
    s.onerror = () => {
      s.remove();
      reject(new Error("load"));
    };
    document.head.appendChild(s);
  }).catch((e) => {
    loading = undefined; // let a retry load it again
    throw e;
  });
  return loading;
}

/** Cloudflare's bot check. A token works once: remount (change `key`) for another. */
export default function Turnstile({
  siteKey,
  onToken,
}: {
  siteKey: string;
  onToken: (token: string) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const cb = useRef(onToken);
  cb.current = onToken;
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let id: string | undefined;
    let gone = false;
    load()
      .then((api) => {
        if (gone || !box.current) return;
        id = api.render(box.current, {
          sitekey: siteKey,
          // The server refuses passes with any other action.
          action: "booking",
          size: "flexible",
          theme: "light",
          callback: (t: string) => cb.current(t),
          "expired-callback": () => cb.current(""),
          "error-callback": () => {
            cb.current("");
            setFailed(true);
          },
        });
      })
      .catch(() => !gone && setFailed(true));
    return () => {
      gone = true;
      if (id) window.turnstile?.remove(id);
    };
  }, [siteKey]);

  return (
    <Box>
      <div ref={box} />
      {failed && (
        <Typography role="alert" sx={{ fontSize: 13, color: "error.main" }}>
          The security check couldn&apos;t load. Check your connection and
          reload the page.
        </Typography>
      )}
    </Box>
  );
}
