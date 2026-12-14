
const getLocalizedValue = (mapField, lang = "en", fallback = "en") => {
  if (!mapField) return "";

  // Case 1: Real Map
  if (mapField instanceof Map) {
    return (
      mapField.get(lang) ||
      mapField.get(fallback) ||
      mapField.values().next().value ||
      ""
    );
  }

  // Case 2: Plain object (after .lean() / .toObject())
  if (typeof mapField === "object" && !Array.isArray(mapField)) {
    return (
      mapField[lang] ||
      mapField[fallback] ||
      Object.values(mapField)[0] || // koi bhi pehli value le lo
      ""
    );
  }

  // Case 3: Already string
  if (typeof mapField === "string") {
    return mapField;
  }

  return "";
};
module.exports = getLocalizedValue;