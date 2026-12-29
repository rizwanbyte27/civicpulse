/*
  Checks whether a password has appeared in a known data leak, using the free
  "Pwned Passwords" service from Have I Been Pwned.

  The password itself never leaves the browser. We turn it into a SHA-1 hash,
  send only the first 5 characters of that hash, get back every leaked hash that
  starts with those 5 characters, and compare the rest here on the device.
  This is called k-anonymity: the service can't tell which password we checked.
*/

const RANGE_URL = "https://api.pwnedpasswords.com/range/";
const DEFAULT_TIMEOUT_MS = 4000;

async function sha1Hex(text) {
  const bytes = new TextEncoder().encode(text);
  const digest = await globalThis.crypto.subtle.digest("SHA-1", bytes);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
}

/*
  Returns { checked, leaked, count }.
  - checked: false if the service couldn't be reached in time. In that case we
    don't block the person (leaked is false), because a slow network shouldn't
    stop someone from signing up.
  - leaked: true if the password is in the leak list.
  - count: how many times it has been seen in leaks.
*/
export async function checkLeakedPassword(password, { fetchImpl = globalThis.fetch, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  const hash = await sha1Hex(password);
  const prefix = hash.slice(0, 5);
  const suffix = hash.slice(5);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchImpl(RANGE_URL + prefix, {
      headers: { "Add-Padding": "true" }, // hides which prefix we asked about
      signal: controller.signal,
    });
    if (!response.ok) return { checked: false, leaked: false, count: 0 };

    const body = await response.text();
    for (const line of body.split("\n")) {
      const [lineSuffix, countText] = line.trim().split(":");
      if (lineSuffix?.toUpperCase() === suffix) {
        const count = Number.parseInt(countText, 10) || 0;
        // Padding lines always have a count of 0, so they never count as leaked.
        return { checked: true, leaked: count > 0, count };
      }
    }
    return { checked: true, leaked: false, count: 0 };
  } catch {
    return { checked: false, leaked: false, count: 0 };
  } finally {
    clearTimeout(timer);
  }
}

export function leakedPasswordMessage(count) {
  const times = count === 1 ? "once" : `${count.toLocaleString("en-IN")} times`;
  return `This password has appeared in data leaks ${times}, so it's easy for attackers to guess. Please choose a different one.`;
}
