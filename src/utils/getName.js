const getName = (nameObj, lang = "en") => {
  if (!nameObj) return "";

  // if it's a Mongoose Map
  if (typeof nameObj.get === "function") {
    return nameObj.get(lang) || nameObj.get("en") || "";
  }

  // fallback if plain object
  return nameObj[lang] || nameObj.en || "";
};

module.exports = getName;
