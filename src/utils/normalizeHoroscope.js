/**
 * normalizeHoroscope.js
 * Utility to clean up malformed fields coming from the Divine Horoscope API.
 *
 * Issues handled:
 * 1. `prediction.luck` array lines sometimes contain a stringified
 *    python-list instead of a clean comma-separated string, e.g.:
 *      "Colors of the day : ['Steel Grey', 'Sandstone']"
 *    should become:
 *      "Colors of the day : Steel Grey, Sandstone"
 *
 * 2. `special.lucky_color_codes` sometimes comes back as a broken,
 *    comma-split python-list string instead of a proper array, e.g.:
 *      ["['#71797E'", "'#786D5F']"]
 *    should become:
 *      ["#71797E", "#786D5F"]
 *
 * Already-clean data is left untouched, so this is safe to always apply.
 */

function normalizeLuckLine(line) {
  if (typeof line !== "string") return line;

  const match = line.match(/^(.*?):\s*(\[.*\])\s*$/);
  if (!match) return line; // clean line, no list pattern -> leave untouched

  const label = match[1].trim();
  const rawList = match[2];

  try {
    const jsonSafe = rawList.replace(/'/g, '"');
    const parsed = JSON.parse(jsonSafe);
    if (Array.isArray(parsed)) {
      return `${label} : ${parsed.join(", ")}`;
    }
  } catch (e) {
    // fallback: strip brackets/quotes manually
    const items = rawList
      .replace(/[\[\]']/g, "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    return `${label} : ${items.join(", ")}`;
  }

  return line;
}

function normalizeLuckArray(luckArr) {
  if (!Array.isArray(luckArr)) return luckArr;
  return luckArr.map(normalizeLuckLine);
}

function normalizeLuckyColorCodes(rawColorCodes) {
  if (!Array.isArray(rawColorCodes)) return rawColorCodes;

  const looksMalformed = rawColorCodes.some(
    (c) => typeof c === "string" && (c.includes("[") || c.includes("'"))
  );

  if (!looksMalformed) {
    // already clean, e.g. ["#40E0D0", "#F7E7CE"]
    return rawColorCodes.map((c) => String(c).trim());
  }

  const joined = rawColorCodes.join(",");

  try {
    const jsonSafe = joined.replace(/'/g, '"');
    const parsed = JSON.parse(jsonSafe);
    if (Array.isArray(parsed)) {
      return parsed.map((c) => String(c).trim());
    }
  } catch (e) {
    // fallback: pull out hex codes directly via regex
    const matches = joined.match(/#[0-9A-Fa-f]{3,8}/g);
    if (matches) return matches;
  }

  return rawColorCodes;
}

/**
 * Normalizes a single Divine API prediction object
 * (the `response.data.data` shape: { sign, date, prediction, special }).
 * Safe to call even if data is already well-formed.
 */
function normalizeHoroscopePrediction(rawData) {
  if (!rawData || typeof rawData !== "object") return rawData;

  // deep clone so we don't mutate the original axios response
  const normalized = JSON.parse(JSON.stringify(rawData));

  if (normalized.prediction?.luck) {
    normalized.prediction.luck = normalizeLuckArray(normalized.prediction.luck);
  }

  if (normalized.special?.lucky_color_codes) {
    normalized.special.lucky_color_codes = normalizeLuckyColorCodes(
      normalized.special.lucky_color_codes
    );
  }

  return normalized;
}

module.exports = {normalizeHoroscopePrediction};