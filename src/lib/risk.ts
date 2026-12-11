/**
 * Deterministic, data-driven risk rules. No person, prompt, or model may add
 * an approval step to an ordinary passing change (I5, P6).
 */

export type RiskLevel = "ROUTINE" | "HIGH_RISK" | "UNKNOWN";

export type DiffAnalysis = {
  files: string[];
  addedLines: number;
  removedLines: number;
  changedLines: number;
  deletedFiles: string[];
  ownedTables: string[];
  diffText: string;
};

export type RiskRule = {
  id: string;
  whyKey: "signIn" | "payments" | "savedInformation" | "removesInformation" | "bigChange";
  description: string;
  matches: (analysis: DiffAnalysis) => boolean;
};

const AUTH_TOKENS = new Set([
  "auth", "authentication", "authenticate", "authorization", "authorize", "login", "logon",
  "signin", "signon", "sign", "session", "password", "credential", "oauth", "oauth2", "jwt",
  "webauthn", "passkey", "2fa", "mfa", "identity", "identityprovider", "signinbutton",
]);
const PAYMENT_TOKENS = new Set([
  "payment", "pay", "billing", "checkout", "invoice", "stripe", "charge", "subscription",
  "refund", "paypal", "braintree", "card", "creditcard", "purchase", "price", "tax",
]);
const STORED_PERSON_TOKENS = new Set([
  "user", "account", "customer", "profile", "person", "people", "order", "address",
  "message", "email", "phone", "medical", "health", "child", "paymentmethod",
]);
const REMOVES_STORED_DATA = /\b(drop\s+(?:table|column)|truncate\s+table|delete\s+from|alter\s+table\s+[^\s]+\s+drop|deleted\s+file\s+mode)\b/i;

function splitCamelCase(value: string): string {
  return value
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2");
}

function singular(token: string): string | null {
  if (token.endsWith("ies") && token.length > 4) return `${token.slice(0, -3)}y`;
  if (token.endsWith("sses") && token.length > 5) return token.slice(0, -2);
  if (token.endsWith("s") && token.length > 3 && !token.endsWith("ss")) return token.slice(0, -1);
  return null;
}

/** Turn real file names, table names and owned-table names into deterministic comparable tokens. */
function identifierTokens(value: string): Set<string> {
  const words = splitCamelCase(value)
    .replace(/[^a-zA-Z0-9]+/g, " ")
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const tokens = new Set<string>(words);
  for (const word of words) {
    const one = singular(word);
    if (one) tokens.add(one);
  }
  for (let size = 2; size <= 3; size += 1) {
    for (let i = 0; i + size <= words.length; i += 1) tokens.add(words.slice(i, i + size).join(""));
  }
  return tokens;
}

function anyTokenMatches(values: string[], wanted: Set<string>): boolean {
  for (const value of values) {
    for (const token of identifierTokens(value)) {
      if (wanted.has(token)) return true;
    }
  }
  return false;
}

function unquoteGitPath(value: string): string {
  if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) {
    return value.slice(1, -1).replace(/\\([\\"])/g, "$1");
  }
  return value;
}

function tableNames(text: string): string[] {
  const names = new Set<string>();
  const identifier = /[`"]?(?:[a-zA-Z_][\w]*\.)?([a-zA-Z_][\w]*)[`"]?/;
  const ddl = new RegExp(`\\b(?:create|alter|drop|truncate)\\s+table\\s+(?:if\\s+(?:not\\s+)?exists\\s+)?${identifier.source}`, "gi");
  const dml = new RegExp(`\\b(?:delete\\s+from|insert\\s+into|update)\\s+${identifier.source}`, "gi");
  for (const regex of [ddl, dml]) {
    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) names.add(match[1].toLowerCase());
  }
  return [...names];
}

/** Parse a real unified diff. Declared owned tables come from project metadata. */
export function analyzeDiff(diffText: string, declaredOwnedTables: string[] = []): DiffAnalysis {
  const files = new Set<string>();
  const deletedFiles = new Set<string>();
  const ownedTables = new Set<string>(declaredOwnedTables.map((name) => name.toLowerCase()));
  let addedLines = 0;
  let removedLines = 0;
  let current: string | null = null;
  let inOwnedTablesFile = false;

  for (const line of diffText.split(/\r?\n/)) {
    const gitHeader = /^diff --git a\/(.+?) b\/(.+)$/.exec(line);
    if (gitHeader) {
      current = unquoteGitPath(gitHeader[2]);
      files.add(current);
      inOwnedTablesFile = /(?:^|\/)proofloop\/owned-tables\.json$/i.test(current);
      continue;
    }
    if (/^deleted file mode\b/i.test(line) && current) deletedFiles.add(current);
    if (line.startsWith("+++ ") && line.includes("/dev/null") && current) deletedFiles.add(current);
    if (line.startsWith("+") && !line.startsWith("+++")) {
      addedLines += 1;
      if (inOwnedTablesFile) {
        const quoted = /"([a-zA-Z_][\w]*)"/g;
        let match: RegExpExecArray | null;
        while ((match = quoted.exec(line)) !== null) ownedTables.add(match[1].toLowerCase());
      }
    } else if (line.startsWith("-") && !line.startsWith("---")) {
      removedLines += 1;
    }
    for (const name of tableNames(line)) ownedTables.add(name);
  }

  return {
    files: [...files].sort(),
    addedLines,
    removedLines,
    changedLines: addedLines + removedLines,
    deletedFiles: [...deletedFiles].sort(),
    ownedTables: [...ownedTables].sort(),
    diffText,
  };
}

export const RISK_RULES: readonly RiskRule[] = [
  {
    id: "authentication",
    whyKey: "signIn",
    description: "Changes how people sign in or touches a sign-in table.",
    matches: (a) => anyTokenMatches([...a.files, ...a.ownedTables], AUTH_TOKENS),
  },
  {
    id: "payments",
    whyKey: "payments",
    description: "Changes how people pay or touches a payment table.",
    matches: (a) => anyTokenMatches([...a.files, ...a.ownedTables], PAYMENT_TOKENS),
  },
  {
    id: "removes-information",
    whyKey: "removesInformation",
    description: "Removes stored information or deletes whole files.",
    matches: (a) => a.deletedFiles.length > 0 || REMOVES_STORED_DATA.test(a.diffText),
  },
  {
    id: "stored-person-data",
    whyKey: "savedInformation",
    description: "Migrates stored information people have saved.",
    matches: (a) => anyTokenMatches([...a.files, ...a.ownedTables], STORED_PERSON_TOKENS),
  },
  {
    id: "more-than-ten-files",
    whyKey: "bigChange",
    description: "Touches more than ten files.",
    matches: (a) => a.files.length > 10,
  },
  {
    id: "more-than-four-hundred-lines",
    whyKey: "bigChange",
    description: "Changes more than four hundred lines.",
    matches: (a) => a.changedLines > 400,
  },
] as const;

export type RiskDecision = {
  level: "ROUTINE" | "HIGH_RISK";
  reasons: string[];
  whyKey: RiskRule["whyKey"] | null;
};

/** The first matching rule decides. Rules are pure and their order is fixed. */
export function classifyRisk(analysis: DiffAnalysis): RiskDecision {
  const matched = RISK_RULES.filter((rule) => rule.matches(analysis));
  if (matched.length === 0) return { level: "ROUTINE", reasons: [], whyKey: null };
  return {
    level: "HIGH_RISK",
    reasons: matched.map((rule) => rule.description),
    whyKey: matched[0].whyKey,
  };
}

export function classifyDiff(diffText: string, declaredOwnedTables: string[] = []): RiskDecision & { analysis: DiffAnalysis } {
  const analysis = analyzeDiff(diffText, declaredOwnedTables);
  return { ...classifyRisk(analysis), analysis };
}
