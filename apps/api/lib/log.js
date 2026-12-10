/* ONE LINE PER SERVER ERROR (end to end review, 10 Dec 2026). Until now the door, the library and the workspace caught their
   errors and said nothing, so a broken sign in left no trace in the host's logs. One JSON line each: where, what, the
   database's own code. Never a token, a code, a body or a person's words. */
export function oops(where, err) {
  try {
    console.error(JSON.stringify({ at: new Date().toISOString(), hub_error: where, message: String(err?.message || err || '').slice(0, 300), code: err?.code || undefined }));
  } catch {}
}
