// Turns "Vishal Footwear, Shamli" and "VISHAL SHAMLI" into comparable token sets,
// so OCR'd names that are shorter/reordered/differently-punctuated than the
// master record can still be recognized as the same customer.

function normalize(str) {
  return (str || "")
    .toUpperCase()
    .replace(/[.,\-_/\\()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokens(str) {
  return normalize(str)
    .split(" ")
    .filter((t) => t.length > 0);
}

// Score = fraction of the OCR'd name's tokens that are found somewhere in the
// candidate (canonical name + its aliases). 1.0 = every word from the scan
// appears in the candidate. This deliberately favors "OCR name is a subset of
// the fuller master name" (e.g. "VISHAL SHAMLI" inside "VISHAL FOOTWEAR SHAMLI").
function scoreAgainstCandidate(ocrName, candidateNames) {
  const ocrTokens = tokens(ocrName);
  if (ocrTokens.length === 0) return 0;

  const candidateTokenSets = candidateNames.map((c) => new Set(tokens(c)));

  let best = 0;
  for (const set of candidateTokenSets) {
    if (set.size === 0) continue;
    const matched = ocrTokens.filter((t) => set.has(t)).length;
    const score = matched / ocrTokens.length;
    if (score > best) best = score;
  }
  return best;
}

// customerMaster: array of { canonicalName, aliases: string[] }
// Returns the best match with its score, or null if the list is empty.
function findBestMatch(ocrName, customerMaster) {
  let best = null;

  for (const customer of customerMaster) {
    const namesToCheck = [customer.canonicalName, ...(customer.aliases || [])];
    const score = scoreAgainstCandidate(ocrName, namesToCheck);
    if (!best || score > best.score) {
      best = { canonicalName: customer.canonicalName, score };
    }
  }

  return best;
}

module.exports = { normalize, tokens, findBestMatch };
