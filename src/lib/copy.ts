/**
 * Every word a person reads lives here. Keep it plain, warm and short.
 * The verification suite reads this file and rejects developer words.
 */

export const copy = {
  brand: "ProofLoop",
  landing: {
    title: "Say what you want changed. See the proof it works.",
    intro:
      "You write in plain English. We make the change in a private workspace, open your app like a real person, take pictures, and show you exactly what we checked.",
    promiseOne: "Ordinary changes ship as soon as the checks pass. You are never asked to approve them.",
    promiseTwo: "Anything delicate waits for one click from you, with the reason written plainly.",
    promiseThree: "Every shipped change can be undone with one click.",
    start: "Continue with GitHub",
    howItWorks: "How it works",
    stepOne: "Connect the project you want help with.",
    stepTwo: "Tell us what you want changed.",
    stepThree: "We check it, show you the proof, and ship it when the checks pass.",
    stepFour: "If something looks wrong later, undo it with one click.",
  },
  buttons: {
    continueWithGithub: "Continue with GitHub",
    signIn: "Sign in",
    saveKey: "Save this key",
    connectProject: "Connect your project",
    makeChange: "Make the change",
    useChecks: "Use these checks",
    shipIt: "Ship it",
    stopChange: "Stop this change",
    tryAgain: "Try again",
    undoChange: "Undo this change",
    seeProof: "See the proof",
    readProof: "Read the proof",
    markAsRead: "Mark as read",
    signOut: "Sign out",
    saveDetails: "Save these details",
    addProject: "Add another project",
    startOver: "Start over",
    lookAtPictures: "Look at the pictures",
    goBack: "Go back",
  },
  labels: {
    whoOwnsIt: "Who owns the project?",
    whatIsItCalled: "What is the project called?",
    whatToChange: "What would you like changed?",
    yourProjects: "Your projects",
    yourChanges: "Your changes",
    waitingForYou: "Waiting for you",
    notices: "Notices",
    checksWeWillUse: "The checks I will use",
    whatChanged: "What changed",
    whatWeChecked: "What we checked",
    whatWeSaw: "What we saw",
    picturesFromTheCheck: "Pictures from the check",
    pagesWeOpened: "Pages we opened",
    noPicturesYet: "No pictures yet. I will take some during the next check.",
    githubKey: "GitHub key",
    keyHelp: "Make a GitHub key that can read and write this project. It is encrypted before it is saved.",
    projectOwner: "Who owns this project on GitHub?",
    projectName: "What is this project called on GitHub?",
    helperKey: "Helper key",
    modelName: "Helper name",
    saveHelper: "Save these details",
    helperSaved: "Your helper details are saved. Nothing else changed.",
    whatHappened: "What happened",
    checkOutput: "What the checks said",
    pagesAndActivity: "Pages and activity",
    proofNumber: "Proof number",
    whatIWillOpen: "What I will open",
    whatIWillDo: "What I will do",
    whatIWillLookFor: "What I will look for",
    picture: "Picture",
    noChecksYet: "The checks are not ready yet.",
    helperAddress: "Helper address",
    checksReady: "These checks are ready to use.",
    decision: "What would you like me to do?",
    signedInAs: "Signed in as",
    noProjects: "You have not connected a project yet.",
    noChanges: "You have not asked for a change yet.",
    nothingWaiting: "Nothing is waiting for you.",
    noNotices: "No notices yet.",
    checkNumber: "Check number",
    happenedOn: "Happened on",
    stillWorking: "I am still working on this. This page updates by itself.",
    decidedOn: "Decided on",
    shippedOn: "Shipped on",
    undoneOn: "Undone on",
    whyYouAreNeeded: "Why you are needed",
    proof: "Proof",
    result: "Result",
    everythingPassed: "Everything passed.",
    somethingFailed: "Something did not pass.",
    couldNotProve: "I could not prove this one.",
  },
  status: {
    preparing: "Getting your project ready",
    working: "Making your change",
    checking: "Checking the change",
    needs_contract: "We need to agree on the checks first",
    needs_decision: "This needs your say-so",
    needs_help: "We need a little help to start",
    shipped: "Shipped",
    stopped: "Stopped",
    undone: "Undone",
    failed: "We could not finish this",
    undecidable: "We could not prove this one",
    unprovable: "We could not prove this one",
  },
  why: {
    signIn: "This changes how people sign in, so we'd like you to look first.",
    payments: "This changes how people pay, so we'd like you to look first.",
    savedInformation:
      "This changes information people have saved, so we'd like you to look first.",
    removesInformation: "This removes information, so we'd like you to look first.",
    bigChange: "This is a big change, so we'd like you to look first.",
    checksChanged:
      "This would change the checks we use. I stopped it and left the checks alone. Please ask for a separate check-up.",
    checksFailed:
      "The checks did not pass after three tries. Nothing has been shipped. Look at the proof, then decide.",
    cannotProve:
      "I could not prove this change. Nothing has been shipped. Look at the proof, then decide.",
    afterShipping:
      "The checks failed after your change went live. Nothing else was changed. You can undo this change right now.",
    helperMissing:
      "I need a helper key before I can start. Nothing was lost. Add your helper key and try again.",
    noChangeMade:
      "I could not make the change you asked for. Nothing was shipped. You can try again with different words.",
    noChecksYet:
      "I need to agree the checks with you before I can change this project.",
  },
  notice: {
    shippedTitle: "Your change is live",
    shippedBody: "What changed: {request} What we checked: {checks} See the proof.",
    needsDecisionTitle: "This needs your say-so",
    needsDecisionBody: "{why}",
    checksTitle: "Please look at the checks I will use",
    checksBody: "I will not use them until you say yes. {summary}",
    afterShippingFailedTitle: "Something looks wrong after shipping",
    afterShippingFailedBody:
      "The checks failed after your change went live. Nothing else was changed. You can undo this change right now.",
    afterShippingPassedTitle: "All still well",
    afterShippingPassedBody: "I checked your project again after shipping. Everything passed.",
    undoneTitle: "Your change was undone",
    undoneBody: "Your project is back the way it was. I checked it again and everything passed.",
    stoppedTitle: "This change was stopped",
    stoppedBody: "Nothing was shipped and nothing was lost.",
    couldNotFinishTitle: "I could not finish this change",
    couldNotFinishBody: "Nothing was shipped. Look at what happened and try again.",
    undoCheckFailedTitle: "I could not check the undone project",
    undoCheckFailedBody: "Your project is back the way it was, but the checks did not pass. Nothing else was changed. Please try again or ask for help.",
  },
  errors: {
    generic:
      "Something went wrong while I was {activity}. Nothing was lost. Please try again. If it keeps happening, tell us this number: {ref}.",
    saveFailed:
      "I could not save your words. Nothing was lost. Please try again. If it keeps happening, tell us this number: {ref}.",
    loadFailed:
      "I could not open this page. Nothing was lost. Please try again. If it keeps happening, tell us this number: {ref}.",
    actionFailed:
      "I could not do that just now. Nothing was lost. Please try again. If it keeps happening, tell us this number: {ref}.",
    notSignedIn: "Please sign in again. Nothing was lost. Use the button on the first page.",
  },
  signIn: {
    title: "Welcome back",
    body: "Use your GitHub key to open ProofLoop. The key is encrypted before it is saved.",
    again: "Continue with GitHub",
  },
  proof: {
    title: "The proof for this change",
    intro: "Here is what I opened, what I looked for, and the pictures I took.",
    noProof: "There is no proof for this change yet.",
  },
} as const;

/** Imperative verbs allowed to begin a button label (I7). */
export const buttonVerbs = [
  "Continue",
  "Connect",
  "Make",
  "Use",
  "Ship",
  "Stop",
  "Try",
  "Undo",
  "See",
  "Read",
  "Mark",
  "Sign",
  "Save",
  "Add",
  "Start",
  "Look",
  "Go",
] as const;

/** Words that may never be shown to a person (I7). */
export const forbiddenWords = [
  "repo",
  "branch",
  "commit",
  "PR",
  "CI",
  "Docker",
  "Playwright",
  "regression",
  "endpoint",
  "deploy log",
  "stack trace",
  "merge conflict",
  "token",
  "cache",
  "sync",
  "render",
  "query",
] as const;

export type StatusKey = keyof typeof copy.status;
export type WhyKey = keyof typeof copy.why;

export function fill(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_whole, key: string) => values[key] ?? "");
}

export function statusText(status: string): string {
  const table = copy.status as Record<string, string>;
  return table[status.toLowerCase()] ?? copy.status.preparing;
}

const plainReplacements: Record<string, string> = {
  repo: "project",
  branch: "place I work",
  commit: "saved version",
  PR: "request",
  CI: "automatic checks",
  Docker: "private workspace",
  Playwright: "browser",
  regression: "problem",
  endpoint: "address",
  "deploy log": "delivery notes",
  "stack trace": "detailed notes",
  "merge conflict": "overlapping changes",
  token: "key",
  cache: "saved copy",
  sync: "update",
  render: "show",
  query: "question",
};

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** A person's own words are shown safely, without developer words. */
export function plainUserText(text: string): string {
  let out = text;
  for (const word of forbiddenWords) {
    const pattern = new RegExp(`\\b${escapeRegExp(word)}\\b`, "gi");
    out = out.replace(pattern, plainReplacements[word.toLowerCase()] ?? "the project");
  }
  return out.replace(/\s+/g, " ").trim();
}
