"use server";

import { redirect } from "next/navigation";
import { friendlyError, logServerError, referenceId } from "@/lib/errors";
import { githubClientFor, requireUser, signInWithGitHubKey, signOut } from "@/lib/auth";
import { runWorkerOnce } from "@/lib/changes/jobs";
import {
  agreeChecks, connectProject, createChange, markNoticeRead, recordDecision,
  requestUndo, saveHelperDetails,
} from "@/lib/changes/service";

function field(form: FormData, name: string): string {
  return String(form.get(name) ?? "").trim();
}

function messageUrl(path: string, message: string): string {
  return `${path}?message=${encodeURIComponent(message)}`;
}

export async function signInAction(form: FormData): Promise<void> {
  let target = "/app";
  try {
    await signInWithGitHubKey(field(form, "githubKey"));
  } catch (error) {
    const ref = referenceId();
    logServerError(ref, "opening your account", error);
    target = messageUrl("/sign-in", friendlyError("actionFailed", "opening your account", ref));
  }
  redirect(target);
}

export async function signOutAction(): Promise<void> {
  await signOut();
  redirect("/");
}

export async function connectProjectAction(form: FormData): Promise<void> {
  let target = "/app";
  try {
    const user = await requireUser();
    const projectId = await connectProject({
      userId: user.id,
      owner: field(form, "owner"),
      name: field(form, "name"),
      client: githubClientFor(user),
    });
    await runWorkerOnce("web-prepare");
    target = `/app/projects/${projectId}`;
  } catch (error) {
    const ref = referenceId();
    logServerError(ref, "connecting your project", error);
    target = messageUrl("/app", friendlyError("actionFailed", "connecting your project", ref));
  }
  redirect(target);
}

export async function saveHelperAction(form: FormData): Promise<void> {
  const projectId = field(form, "projectId");
  let target = `/app/projects/${projectId}`;
  try {
    const user = await requireUser();
    await saveHelperDetails({
      projectId,
      userId: user.id,
      helperName: field(form, "helperName"),
      helperKey: field(form, "helperKey"),
      helperBaseUrl: field(form, "helperBaseUrl"),
    });
  } catch (error) {
    const ref = referenceId();
    logServerError(ref, "saving your helper details", error);
    target = messageUrl(target, friendlyError("saveFailed", "saving your helper details", ref));
  }
  redirect(target);
}

export async function agreeChecksAction(form: FormData): Promise<void> {
  const projectId = field(form, "projectId");
  let target = `/app/projects/${projectId}`;
  try {
    const user = await requireUser();
    await agreeChecks(projectId, field(form, "contractId"), user.id);
  } catch (error) {
    const ref = referenceId();
    logServerError(ref, "saving your checks", error);
    target = messageUrl(target, friendlyError("actionFailed", "saving your checks", ref));
  }
  redirect(target);
}

export async function requestChangeAction(form: FormData): Promise<void> {
  let target = "/app";
  try {
    const user = await requireUser();
    const projectId = field(form, "projectId");
    const changeId = await createChange({ projectId, userId: user.id, requestText: field(form, "requestText") });
    await runWorkerOnce("web-change");
    target = `/app/changes/${changeId}`;
  } catch (error) {
    const ref = referenceId();
    logServerError(ref, "starting your change", error);
    target = messageUrl("/app", friendlyError("actionFailed", "starting your change", ref));
  }
  redirect(target);
}

export async function decisionAction(form: FormData): Promise<void> {
  const changeId = field(form, "changeId");
  let target = `/app/changes/${changeId}`;
  try {
    const user = await requireUser();
    const choice = field(form, "choice");
    if (choice !== "SHIP" && choice !== "STOP" && choice !== "RETRY") throw new Error("An unknown choice was sent.");
    await recordDecision({ changeId, userId: user.id, choice });
    await runWorkerOnce("web-decision");
  } catch (error) {
    const ref = referenceId();
    logServerError(ref, "saving your decision", error);
    target = messageUrl(target, friendlyError("actionFailed", "saving your decision", ref));
  }
  redirect(target);
}

export async function undoAction(form: FormData): Promise<void> {
  const changeId = field(form, "changeId");
  let target = `/app/changes/${changeId}`;
  try {
    const user = await requireUser();
    await requestUndo(changeId, user.id);
    await runWorkerOnce("web-undo");
  } catch (error) {
    const ref = referenceId();
    logServerError(ref, "starting the undo", error);
    target = messageUrl(target, friendlyError("actionFailed", "starting the undo", ref));
  }
  redirect(target);
}

export async function markNoticeReadAction(form: FormData): Promise<void> {
  try {
    const user = await requireUser();
    await markNoticeRead(field(form, "noticeId"), user.id);
  } catch (error) {
    logServerError("NOTICE", "marking a notice as read", error);
  }
  redirect("/app/notices");
}
