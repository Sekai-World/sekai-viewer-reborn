import { account } from "#classic/account/account.svelte.js";

let scriptReady: Promise<void> | undefined;

function loadAdSense(client: string): Promise<void> {
  scriptReady ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.async = true;
    script.crossOrigin = "anonymous";
    script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(client)}`;
    script.onload = () => resolve();
    script.onerror = () => {
      script.remove();
      scriptReady = undefined;
      reject(new Error("AdSense unavailable"));
    };
    document.head.append(script);
  });
  return scriptReady;
}

export function observeAd(unit: HTMLModElement): () => void {
  let active = true;
  let started = false;
  let viewport: IntersectionObserver | undefined;
  const eligible = () => active && unit.isConnected && account.adsAllowed;
  const status = new MutationObserver(() => {
    if (unit.dataset.adStatus === "unfilled") hide();
  });

  function dispose() {
    active = false;
    viewport?.disconnect();
    status.disconnect();
  }

  function hide() {
    if (active && unit.parentElement) unit.parentElement.hidden = true;
    dispose();
  }

  async function request() {
    if (started || !eligible() || !unit.dataset.adClient) return;
    started = true;
    viewport?.disconnect();
    try {
      await loadAdSense(unit.dataset.adClient);
      if (!eligible()) return;
      status.observe(unit, { attributeFilter: ["data-ad-status"] });
      const ads: Window & { adsbygoogle?: object[] } = window;
      ads.adsbygoogle ??= [];
      ads.adsbygoogle.push({});
    } catch {
      hide();
    }
  }

  if (typeof IntersectionObserver === "undefined") {
    void request();
  } else {
    viewport = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) void request();
      },
      { rootMargin: "200px" }
    );
    viewport.observe(unit);
  }
  return dispose;
}
