'use client';

import { Panel, PanelBody, PanelHeader, Text, TrendChart } from '@appmap/ui';
import type { Measurement, Split, Week } from '@/lib/measurement';

const h = (x: number | null) => (x === null ? '–' : x < 48 ? `${Math.round(x * 10) / 10} h` : `${Math.round((x / 24) * 10) / 10} d`);
const pct = (x: number | null) => (x === null ? '–' : `${Math.round(x * 100)}%`);
const num = (x: number | null, digits = 1) => (x === null ? '–' : String(Math.round(x * 10 ** digits) / 10 ** digits));
const cell = { padding: '6px 10px', textAlign: 'right', whiteSpace: 'nowrap', borderTop: '1px solid color-mix(in srgb, currentColor 12%, transparent)' } as const;
const head = { ...cell, fontWeight: 500, borderTop: 'none' } as const;

function Chart({ label, points, unit }: { label: string; points: Measurement['parallel']['agents']; unit?: string }) {
  return (
    <div>
      <Text variant="small" tone="muted">{label}</Text>
      {points.length ? <TrendChart label={unit ? `${label} (${unit})` : label} points={points} style={{ marginTop: '6px' }} /> : <Text as="p" variant="small" tone="faint">No data yet.</Text>}
    </div>
  );
}

const SPLIT: Array<[keyof Split, string]> = [
  ['waitingToStart', 'Waiting to start'],
  ['agentWorking', 'Agent working'],
  ['waitingForReview', 'Waiting for review'],
  ['reviewing', 'Reviewing'],
  ['total', 'Ticket to merge'],
  ['prOpenToMerge', 'PR open to merge'],
];

const ROWS: Array<[string, (w: Week) => string]> = [
  ['Tickets merged', (w) => String(w.throughput)],
  ...SPLIT.map(([k, label]) => [label, (w: Week) => h(w.ticketToMerge[k])] as [string, (w: Week) => string]),
  ['Step-ins per ticket', (w) => num(w.stepInsPerTicket)],
  ['Changes requested', (w) => String(w.rework.changesRequested)],
  ['Reverts', (w) => String(w.rework.reverts)],
  ['First-pass rate', (w) => pct(w.firstPassRate)],
  ['Tokens per merged change', (w) => (w.tokensPerMergedChange === null ? '–' : Math.round(w.tokensPerMergedChange).toLocaleString('en'))],
];

const TRENDS: Array<[string, (w: Week) => number | null]> = [
  ['Tickets merged', (w) => w.throughput],
  ['Ticket to merge, hours', (w) => w.ticketToMerge.total],
  ['Step-ins per ticket', (w) => w.stepInsPerTicket],
  ['First-pass rate, %', (w) => (w.firstPassRate === null ? null : Math.round(w.firstPassRate * 100))],
];

/** The measurement page (spec 5f). Data to learn from: no score, no ranking, no target, and nothing by person. */
export default function MeasureView({ m }: { m: Measurement | null }) {
  return (
    <main style={{ maxWidth: '1200px', margin: '0 auto', padding: '32px 24px', display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <div>
        <Text as="h1" variant="title" style={{ marginBottom: '8px' }}>Measure</Text>
        <Text as="p" tone="muted">How agents and the developer work together, from GitHub, the AppMap plugin and AppMap itself. It measures the work, not a person. It has no score, no ranking and no target.</Text>
      </div>
      {m === null ? (
        <Panel><PanelBody><Text tone="muted">The measurement page needs the AppMap database and the GitHub sync.</Text></PanelBody></Panel>
      ) : m.collecting ? (
        <Panel>
          <PanelHeader title="Collecting data" meta={`${m.collecting.days} of ${m.collecting.needed} days`} />
          <PanelBody>
            <Text tone="muted">AppMap shows numbers after about two weeks of data. Until then it collects: ticket picks, step-ins, pull requests, reviews and, with the plugin, agent sessions and tokens.</Text>
          </PanelBody>
        </Panel>
      ) : (
        <>
          <Panel>
            <PanelHeader title="Agents in parallel" />
            <PanelBody>
              <Text as="p" variant="small" tone="muted" style={{ marginBottom: '12px' }}>Per day: the most agent sessions at the same time, the tickets merged, and the median wait for the first review. It shows the data; it does not compute a best number of agents.</Text>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '16px' }}>
                <Chart label="Agents at the same time" points={m.parallel.agents} />
                <Chart label="Tickets merged" points={m.parallel.mergedTickets} />
                <Chart label="Wait for the first review" points={m.parallel.waitingHours} unit="hours" />
              </div>
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader title="Weekly view" meta={`${m.weeks.length} weeks`} />
            <PanelBody>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: '13px' }}>
                  <thead>
                    <tr>
                      <th style={{ ...head, textAlign: 'left' }}>Week of</th>
                      {m.weeks.map((w) => <th key={w.week} style={head}>{w.week.slice(5)}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {ROWS.map(([label, value]) => (
                      <tr key={label}>
                        <th scope="row" style={{ ...cell, textAlign: 'left', fontWeight: 400 }}>{label}</th>
                        {m.weeks.map((w) => <td key={w.week} style={cell}>{value(w)}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '16px', marginTop: '16px' }}>
                {TRENDS.map(([label, value]) => (
                  <Chart key={label} label={label} points={m.weeks.flatMap((w) => { const v = value(w); return v === null ? [] : [{ at: `${w.week}T00:00:00Z`, value: Math.round(v * 10) / 10 }]; })} />
                ))}
              </div>
              <Text as="p" variant="small" tone="faint" style={{ marginTop: '12px' }}>
                Ticket to merge starts when the ticket is picked (Copy prompt on the Tickets page). Waiting to start ends at the first commit, agent working at the pull request, waiting for review at the first review, and reviewing at the merge. Tokens come from the plugin. People refused {m.refusedOptions} {m.refusedOptions === 1 ? 'option' : 'options'} in recorded decisions.
              </Text>
            </PanelBody>
          </Panel>

          {(m.bySteps.length > 0 || m.byModel.length > 0) && (
            <Panel>
              {/* The workflow steps and models of .map/workflow.yaml (#107). The data shows if a choice pays off. */}
              <PanelHeader title="By step and model" />
              <PanelBody style={{ display: 'flex', gap: '32px', flexWrap: 'wrap' }}>
                <table aria-label="Tokens by step" style={{ borderCollapse: 'collapse', fontSize: '13px' }}>
                  <thead><tr><th style={{ ...head, textAlign: 'left' }}>Step</th><th style={head}>Tokens</th><th style={head}>Sessions</th></tr></thead>
                  <tbody>
                    {m.bySteps.map((s) => (
                      <tr key={s.step}><th scope="row" style={{ ...cell, textAlign: 'left', fontWeight: 400 }}>{s.step}</th><td style={cell}>{s.tokens.toLocaleString('en')}</td><td style={cell}>{s.sessions}</td></tr>
                    ))}
                  </tbody>
                </table>
                <table aria-label="Tokens and outcomes by model" style={{ borderCollapse: 'collapse', fontSize: '13px' }}>
                  <thead><tr><th style={{ ...head, textAlign: 'left' }}>Model</th><th style={head}>Tokens</th><th style={head}>Tickets</th><th style={head}>Merged</th></tr></thead>
                  <tbody>
                    {m.byModel.map((x) => (
                      <tr key={x.model}><th scope="row" style={{ ...cell, textAlign: 'left', fontWeight: 400 }}>{x.model}</th><td style={cell}>{x.tokens.toLocaleString('en')}</td><td style={cell}>{x.tickets}</td><td style={cell}>{x.merged}</td></tr>
                    ))}
                  </tbody>
                </table>
              </PanelBody>
            </Panel>
          )}

          <Panel>
            <PanelHeader title="By kind of run" />
            <PanelBody>
              <table style={{ borderCollapse: 'collapse', fontSize: '13px' }}>
                <thead><tr><th style={{ ...head, textAlign: 'left' }}>Kind</th><th style={head}>Tickets merged</th><th style={head}>Ticket to merge (median)</th></tr></thead>
                <tbody>
                  {m.byKind.map((k) => (
                    <tr key={k.kind}><th scope="row" style={{ ...cell, textAlign: 'left', fontWeight: 400 }}>{k.kind}</th><td style={cell}>{k.tickets}</td><td style={cell}>{h(k.ticketToMerge)}</td></tr>
                  ))}
                </tbody>
              </table>
            </PanelBody>
          </Panel>
        </>
      )}
    </main>
  );
}
