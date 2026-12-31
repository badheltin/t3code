import { scopeProjectRef, scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { Bot } from "@t3tools/contracts/settings";
import { useRouter } from "@tanstack/react-router";
import { T, useGT } from "gt-react";
import { PlusIcon } from "lucide-react";
import { useState } from "react";

import { useHandleNewThread } from "../hooks/useHandleNewThread";
import { usePrimarySettings, useUpdatePrimarySettings } from "../hooks/useSettings";
import { useProjects, useQuietThreadShell } from "../state/entities";
import { usePrimaryEnvironmentId } from "../state/environments";
import { randomUUID } from "../lib/utils";
import { buildThreadRouteParams } from "../threadRoutes";
import { Button } from "../components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogTitle,
} from "../components/ui/dialog";
import { Input } from "../components/ui/input";
import { Textarea } from "../components/ui/textarea";
import { BotMascot } from "./BotMascot";

// Bots live in the primary environment's settings; its server gives their threads identity and memory.
export function BotRow() {
  const gt = useGT();
  const bots = usePrimarySettings((settings) => settings.bots);
  const updateSettings = useUpdatePrimarySettings();
  const setBots = (next: (all: readonly Bot[]) => readonly Bot[]) =>
    void updateSettings({ bots: next(bots) });
  const [editing, setEditing] = useState<Bot | null>(null);

  const save = (bot: Bot) =>
    setBots((all) =>
      all.some((other) => other.id === bot.id)
        ? all.map((other) => (other.id === bot.id ? bot : other))
        : [...all, bot],
    );

  return (
    <div className="flex flex-wrap items-center gap-1 px-2 pb-1">
      {bots.map((bot) => (
        <BotTile key={bot.id} bot={bot} onSave={save} onEdit={() => setEditing(bot)} />
      ))}
      <Button
        variant="ghost"
        size="icon"
        aria-label={gt`New bot`}
        title={gt`New bot`}
        onClick={() => setEditing({ id: randomUUID(), name: "", instructions: "", threadId: null })}
      >
        <PlusIcon />
      </Button>
      {editing ? (
        <BotDialog
          key={editing.id}
          bot={editing}
          exists={bots.some((bot) => bot.id === editing.id)}
          onClose={() => setEditing(null)}
          onSave={save}
          onDelete={() => setBots((all) => all.filter((bot) => bot.id !== editing.id))}
        />
      ) : null}
    </div>
  );
}

function BotTile({
  bot,
  onSave,
  onEdit,
}: {
  readonly bot: Bot;
  readonly onSave: (bot: Bot) => void;
  readonly onEdit: () => void;
}) {
  const gt = useGT();
  const router = useRouter();
  const { defaultProjectRef, handleNewThread } = useHandleNewThread();
  const environmentId = usePrimaryEnvironmentId();
  const projects = useProjects();
  const ref = bot.threadId && environmentId ? scopeThreadRef(environmentId, bot.threadId) : null;
  const shell = useQuietThreadShell(ref);

  const open = async () => {
    // A thread that was never sent, or was deleted, has no shell: start over.
    if (ref && shell) {
      await router.navigate({
        to: "/$environmentId/$threadId",
        params: buildThreadRouteParams(ref),
      });
      return;
    }
    // The thread has to live on the server that knows the bot.
    const own = projects.find((project) => project.environmentId === environmentId);
    const project =
      defaultProjectRef?.environmentId === environmentId
        ? defaultProjectRef
        : own && scopeProjectRef(own.environmentId, own.id);
    if (!project) return;
    const created = await handleNewThread(project, { environmentSelection: "manual" });
    if (created) onSave({ ...bot, threadId: created.threadId });
  };

  return (
    <Button
      variant="ghost"
      size="icon-lg"
      className="relative"
      aria-label={bot.name}
      title={`${bot.name} · ${gt`right-click to edit`}`}
      onClick={() => void open()}
      onContextMenu={(event) => {
        event.preventDefault();
        onEdit();
      }}
    >
      <span className="size-8">
        <BotMascot seed={bot.id} />
      </span>
      {shell?.runtime?.status === "running" ? (
        <span
          aria-label={gt`Working`}
          className="absolute right-0 bottom-0 size-2.5 rounded-full border-2 border-sidebar bg-success"
        />
      ) : null}
    </Button>
  );
}

function BotDialog({
  bot,
  exists,
  onClose,
  onSave,
  onDelete,
}: {
  readonly bot: Bot;
  readonly exists: boolean;
  readonly onClose: () => void;
  readonly onSave: (bot: Bot) => void;
  readonly onDelete: () => void;
}) {
  const gt = useGT();
  const [name, setName] = useState(bot.name);
  const [instructions, setInstructions] = useState(bot.instructions);
  const finish = (action: () => void) => {
    action();
    onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{exists ? <T>Edit bot</T> : <T>New bot</T>}</DialogTitle>
        </DialogHeader>
        <DialogPanel>
          <div className="flex flex-col gap-3">
            <Input
              aria-label={gt`Name`}
              placeholder={gt`Name`}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
            <Textarea
              aria-label={gt`Instructions`}
              placeholder={gt`What this bot does and how it answers`}
              value={instructions}
              onChange={(event) => setInstructions(event.target.value)}
            />
          </div>
        </DialogPanel>
        <DialogFooter>
          {exists ? (
            <>
              <Button variant="ghost" onClick={() => finish(onDelete)}>
                <T>Delete</T>
              </Button>
              <Button
                variant="ghost"
                onClick={() => finish(() => onSave({ ...bot, threadId: null }))}
              >
                <T>Reset chat</T>
              </Button>
            </>
          ) : null}
          <Button
            disabled={!name.trim()}
            onClick={() => finish(() => onSave({ ...bot, name: name.trim(), instructions }))}
          >
            <T>Save</T>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
