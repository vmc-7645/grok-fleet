// Usage — tokens per session from signals.json, today vs earlier.

import { List, Icon, Color } from "@raycast/api";
import { useEffect, useState } from "react";
import { basename } from "path";
import { readTranscripts, TranscriptMeta } from "./lib/history";
import { totalTokens, fmtTokens } from "./lib/usage";

export default function Command() {
  const [rows, setRows] = useState<TranscriptMeta[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const metas = [...readTranscripts().values()].filter(
      (m) => totalTokens(m) > 0,
    );
    metas.sort((a, b) => b.updatedAt - a.updatedAt);
    setRows(metas);
    setIsLoading(false);
  }, []);

  const startOfToday = (() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  })();
  const today = rows.filter((r) => r.updatedAt >= startOfToday);
  const earlier = rows.filter((r) => r.updatedAt < startOfToday);
  const sumTok = (a: TranscriptMeta[]) =>
    a.reduce((n, r) => n + totalTokens(r), 0);

  const Item = (r: TranscriptMeta) => (
    <List.Item
      key={r.sessionId}
      icon={{ source: Icon.Coins, tintColor: Color.Yellow }}
      title={basename(r.cwd) || "?"}
      subtitle={r.title}
      accessories={[{ tag: fmtTokens(totalTokens(r)) }]}
    />
  );

  return (
    <List
      isLoading={isLoading}
      searchBarPlaceholder="Tokens from session signals — not a SuperGrok bill"
    >
      {!isLoading && rows.length === 0 && (
        <List.EmptyView
          icon={{ source: Icon.Coins, tintColor: Color.Yellow }}
          title="No usage yet"
          description="Sessions with token usage will show up here."
        />
      )}
      <List.Section title={`Today — ${fmtTokens(sumTok(today))} tokens`}>
        {today.map(Item)}
      </List.Section>
      <List.Section title={`Earlier — ${fmtTokens(sumTok(earlier))} tokens`}>
        {earlier.map(Item)}
      </List.Section>
    </List>
  );
}
