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

const AUTH_WORDS = /\b(auth|authentication|login|logon|signin|sign-in|session|password|credential|oauth|jwt)\b/i;
const PAYMENT_WORDS = /\b(payment|payments|billing|checkout|invoice|invoices|stripe|charge|charges|subscription|refund)\b/i;
const STORED_PERSON_WORDS = /\b(user|users|account|accounts|customer|customers|profile|profiles|order|orders|address|addresses|message|messages)\b/i;
const REMOVES_STORED_DATA = /\b(drop\s+table|drop\s+column|truncate\s+table|delete\s+from|alter\s+table\s+[^\s]+\s+drop)\b/i;

function tableNames(text: string): string[] {
  const names = new Set<string>();
  const ddl = /\b(?:create|alter|drop|truncate)\s+table\s+(?:if\s+(?:not\s+)?exists\s+)?["`]?([a-zA-Z_][\w]*)["`]?/gi;
  const dml = /\b(?:delete\s+from|insert\s+into|update)\s+["`]?([a-zA-Z_][\w]*)["`]?/gi;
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
      current = gitHeader[2];
      files.add(current);
      inOwnedTablesFile = /(?:^|\/)proofloop\/owned-tables\.json$/i.test(current);
      continue;
    }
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
    matches: (a) => a.files.some((file) => AUTH_WORDS.test(file)) || a.ownedTables.some((table) => AUTH_WORDS.test(table)),
  },
  {
    id: "payments",
    whyKey: "payments",
    description: "Changes how people pay or touches a payment table.",
    matches: (a) => a.files.some((file) => PAYMENT_WORDS.test(file)) || a.ownedTables.some((table) => PAYMENT_WORDS.test(table)),
  },
  {
    id: "stored-person-data",
    whyKey: "savedInformation",
    description: "Migrates stored information people have saved.",
    matches: (a) =>
      REMOVES_STORED_DATA.test(a.diffText) &&
      (a.ownedTables.some((table) => STORED_PERSON_WORDS.test(table)) || STORED_PERSON_WORDS.test(a.diffText)),
  },
  {
    id: "removes-information",
    whyKey: "removesInformation",
    description: "Removes stored information or deletes whole files.",
    matches: (a) => a.deletedFiles.length > 0 || /\b(drop\s+table|truncate\s+table|delete\s+from)\b/i.test(a.diffText),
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
