// Grok Build — config control panel: edit config.toml / AGENTS.md, inspect
// hooks / plugins / model, run doctor, show version.

import {
  List,
  ActionPanel,
  Action,
  Icon,
  Detail,
  Form,
  showHUD,
  closeMainWindow,
  useNavigation,
} from "@raycast/api";
import { useEffect, useState } from "react";
import {
  configPaths,
  hookEvents,
  enabledPlugins,
  currentModel,
  setModel,
  ensureFile,
  grokVersion,
  MODELS,
} from "./lib/config";
import { hooksDir } from "./lib/paths";
import { openInEditor, runDoctor } from "./lib/grok";
import { prefs } from "./lib/prefs";

export default function Command() {
  const { push } = useNavigation();
  const [version, setVersion] = useState("…");
  const [plugins, setPlugins] = useState("…");
  useEffect(() => {
    grokVersion().then(setVersion);
    enabledPlugins()
      .then((p) => setPlugins(p.join(", ") || "none"))
      .catch(() => setPlugins("none"));
  }, []);
  const editor = prefs().editorCommand || "code";
  const edit = async (p: string) => {
    await closeMainWindow();
    await openInEditor(p, editor);
  };

  return (
    <List searchBarPlaceholder="Grok config…">
      <List.Section title="Edit">
        <Row
          icon={Icon.Gear}
          title="config.toml"
          onAction={() =>
            edit(ensureFile(configPaths.config, "# grok config\n"))
          }
        />
        <Row
          icon={Icon.Document}
          title="Global AGENTS.md"
          onAction={() =>
            edit(ensureFile(configPaths.globalMemory, "# Global memory\n\n"))
          }
        />
      </List.Section>
      <List.Section title="Inspect">
        <Row
          icon={Icon.Bolt}
          title="Hooks"
          subtitle={
            hookEvents()
              .map((h) => `${h.event}(${h.count})`)
              .join("  ") || hooksDir()
          }
          onAction={() => push(<HooksView />)}
        />
        <Row icon={Icon.Box} title="Plugins" subtitle={plugins} />
        <Row
          icon={Icon.LightBulb}
          title="Default model"
          subtitle={currentModel()}
          onAction={() => push(<ModelPicker />)}
        />
      </List.Section>
      <List.Section title="Tools">
        <Row
          icon={Icon.Terminal}
          title="Run grok doctor"
          onAction={async () => {
            await closeMainWindow();
            await runDoctor();
          }}
        />
        <Row icon={Icon.Info} title="Version" subtitle={version} />
      </List.Section>
    </List>
  );
}

function Row({
  icon,
  title,
  subtitle,
  onAction,
}: {
  icon: Icon;
  title: string;
  subtitle?: string;
  onAction?: () => void;
}) {
  return (
    <List.Item
      icon={icon}
      title={title}
      subtitle={subtitle}
      actions={
        onAction ? (
          <ActionPanel>
            <Action title={title} icon={icon} onAction={onAction} />
          </ActionPanel>
        ) : undefined
      }
    />
  );
}

function HooksView() {
  const events = hookEvents();
  let md = "# Hooks\n\n";
  if (events.length === 0) {
    md += `_No hook files in \`${hooksDir()}\`._\n`;
  } else {
    for (const { event, count } of events) {
      md += `- **${event}** — ${count} handler(s)\n`;
    }
  }
  return <Detail markdown={md} />;
}

function ModelPicker() {
  const { pop } = useNavigation();
  async function submit(values: Form.Values) {
    setModel(String(values.model));
    await showHUD(`Default model: ${String(values.model)}`);
    pop();
  }
  return (
    <Form
      actions={
        <ActionPanel>
          <Action.SubmitForm title="Set Model" onSubmit={submit} />
        </ActionPanel>
      }
    >
      <Form.Dropdown
        id="model"
        title="Default model"
        defaultValue={currentModel()}
      >
        {MODELS.map((m) => (
          <Form.Dropdown.Item key={m.value} value={m.value} title={m.title} />
        ))}
      </Form.Dropdown>
    </Form>
  );
}
