// Never resubmit a slow write. Firestore owns retries, including across reconnects.
export async function waitForRegisterWrite(commit, onQueued) {
  if (!onQueued) return commit;
  let timer;
  let offline;
  const queued = new Promise((resolve) => {
    offline = () => resolve(true);
    if (globalThis.navigator?.onLine === false) offline();
    else {
      globalThis.addEventListener?.("offline", offline);
      timer = setTimeout(offline, 10000);
    }
  });
  try {
    if (await Promise.race([commit.then(() => false), queued])) onQueued(commit);
  } finally {
    clearTimeout(timer);
    globalThis.removeEventListener?.("offline", offline);
  }
}
