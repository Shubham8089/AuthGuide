import { Ban, Bot, User } from "lucide-react";
import type { TGuide, TFactBase } from "@/lib/schema";
import { Drafts, type DraftType } from "./Drafts";
import Link from "next/link";
import { StepsFlow, OWNER_STYLE } from "./Flow";
import { ClaimDetail, ClaimRefs, type ClaimMap } from "./ClaimRefs";
import { Markdown } from "./Markdown";
import { Card, ConfidencePill, Section, SourceChip } from "./ui";
import { VerdictCard } from "./VerdictCard";
import { QuickFactsRow } from "./QuickFacts";
import { Feedback } from "./Feedback";
import { CollapsibleSection } from "./Collapsible";
import { TestedChip } from "./TestedChip";
import { Badge } from "@/components/ui/badge";

const OWNER: Record<string, string> = Object.fromEntries(Object.entries(OWNER_STYLE).map(([k, v]) => [k, v.label]));

export function GuideView({ guide, factBase, slug, guideId }: { guide: TGuide; factBase: TFactBase | null; slug?: string; guideId?: string }) {
  const claims: ClaimMap = Object.fromEntries((factBase?.claims ?? []).map((c) => [c.key, c]));
  const draftTypes: DraftType[] = guide.artifacts.map((a) => ({ id: a.id, title: a.title }));
  for (const t of guide.agentHelp.agentCanDo) if (t.artifactId && !draftTypes.some((d) => d.id === t.artifactId)) draftTypes.push({ id: t.artifactId, title: t.task });
  const appSlug = slug ?? guide.appSlug;
  const claimInfo = Object.fromEntries((factBase?.claims ?? []).map((c) => [c.key, c.statement.slice(0, 160)]));
  // One definition everywhere: % of CITED claims that are High, from verdict.confidenceBreakdown (same source as the header line).
  const b = guide.verdict.confidenceBreakdown;
  const cited = b ? b.high + b.medium + b.low + b.unknown : 0;
  const high = b && cited > 0 ? Math.round((b.high / cited) * 100) : null;

  return (
    <div>
      <VerdictCard v={guide.verdict} claims={claims} />
      <QuickFactsRow facts={guide.quickFacts} />
      <TestedChip claims={factBase?.claims ?? []} fallbackDate={factBase?.researchedAt} />
      {factBase && (
        <p className="mt-3 text-xs text-muted-foreground">
          Researched {new Date(factBase.researchedAt).toLocaleDateString("en", { dateStyle: "medium", timeZone: "UTC" })} · {factBase.sourcesUsed.length} sources
          {` · ${factBase.claims.length} claims total`}{high !== null && ` · ${high}% of cited claims High`}
        </p>
      )}

      {guide.whatChangesThis.length > 0 && (
        <Section title="What changes it">
          <ul className="list-disc space-y-1.5 pl-5 text-sm marker:text-muted-foreground">{guide.whatChangesThis.map((w, i) => <li key={i}>{w}</li>)}</ul>
        </Section>
      )}

      <Section title="Steps">
        <StepsFlow guide={guide} />
        <ol className="space-y-2.5">
          {[...guide.steps].sort((a, b) => a.order - b.order).map((s) => (
            <li key={s.order} id={`step-${s.order}`}>
              <Card>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="flex size-6 items-center justify-center rounded-md bg-secondary text-xs font-semibold tabular-nums">{s.order}</span>
                  <h3 className="font-medium">{s.title}</h3>
                  <Badge variant="outline">{OWNER[s.owner]}</Badge>
                  <span className="text-xs text-muted-foreground">{s.effort}{s.waitTime ? ` · wait ${s.waitTime}` : ""}</span>
                </div>
                <div className="mt-2"><Markdown text={s.detail} /></div>
                <div className="mt-2"><ClaimRefs keys={s.claimKeys} claims={claims} /></div>
                <Feedback slug={appSlug} guideId={guideId} stepOrder={s.order} />
              </Card>
            </li>
          ))}
        </ol>
        <Feedback slug={appSlug} guideId={guideId} label="Did this guide work overall?" />
      </Section>

      {(guide.scopes.recommended.length > 0 || guide.scopes.avoid.length > 0) && (
        <CollapsibleSection title="Scopes" count={guide.scopes.recommended.length + guide.scopes.avoid.length}>
          <Card>
            <ul className="space-y-2 text-sm">
              {guide.scopes.recommended.map((s) => (
                <li key={s.name}><code className="rounded border border-border bg-secondary px-1 py-0.5 font-mono text-xs">{s.name}</code>{s.tier && <span className="ml-2 text-xs text-muted-foreground">{s.tier}</span>} <span className="text-muted-foreground">{s.why}</span></li>
              ))}
              {guide.scopes.avoid.map((s) => (
                <li key={s.name}><span className="inline-flex items-center gap-1 text-xs font-medium" style={{ color: "var(--low-fg)" }}><Ban className="size-3" aria-hidden />Avoid</span> <code className="rounded border border-border bg-secondary px-1 py-0.5 font-mono text-xs">{s.name}</code> <span className="text-muted-foreground">{s.why}</span></li>
              ))}
            </ul>
            <div className="mt-2"><ClaimRefs keys={guide.scopes.claimKeys} claims={claims} /></div>
          </Card>
        </CollapsibleSection>
      )}

      {guide.requirements.length > 0 && (
        <CollapsibleSection title="Requirements" count={guide.requirements.length}>
          <ul className="space-y-2">
            {guide.requirements.map((r, i) => (
              <li key={i} className="text-sm"><div>{r.item}</div><div className="mt-1"><ClaimRefs keys={r.claimKeys} claims={claims} /></div></li>
            ))}
          </ul>
        </CollapsibleSection>
      )}

      {guide.blockers.length > 0 && (
        <CollapsibleSection title="Blockers" count={guide.blockers.length}>
          <div className="space-y-3">
            {guide.blockers.map((b, i) => (
              <Card key={i} className="scroll-mt-4"><span id={`blocker-${i}`} />
                <h3 className="font-medium">{b.blocker}</h3>
                <p className="mt-1 text-sm">{b.howToHandle}</p>
                <div className="mt-2"><ClaimRefs keys={b.claimKeys} claims={claims} /></div>
              </Card>
            ))}
          </div>
        </CollapsibleSection>
      )}

      {guide.alternatives.length > 0 && (
        <Section title="Alternatives">
          <div className="grid gap-3 sm:grid-cols-2">
            {guide.alternatives.map((a, i) => (
              <Card key={i} className="scroll-mt-4">
                <span id={`alt-${i}`} className="scroll-mt-4" />
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-medium">{a.title}</h3>
                  <ConfidencePill level={a.confidence} />
                </div>
                <p className="mt-1 text-sm">{a.whenItFits}</p>
                <p className="mt-1 text-xs text-muted-foreground">Setup {a.setupTime}</p>
                {a.tradeoffs.length > 0 && (
                  <ul className="mt-2 list-disc pl-5 text-sm text-muted-foreground">{a.tradeoffs.map((t, j) => <li key={j}>{t}</li>)}</ul>
                )}
                <div className="mt-2"><ClaimRefs keys={a.claimKeys} claims={claims} /></div>
              </Card>
            ))}
          </div>
        </Section>
      )}

      <Section title="Who does what">
        <div className="grid gap-3 sm:grid-cols-2">
          <Card>
            <h3 className="mb-2 flex items-center gap-1.5 font-medium"><Bot className="size-4 text-muted-foreground" aria-hidden />Agent</h3>
            <ul className="space-y-1 text-sm">
              {guide.agentHelp.agentCanDo.map((t, i) => (
                <li key={i}>
                  {t.task}
                </li>
              ))}
            </ul>
          </Card>
          <Card>
            <h3 className="mb-2 flex items-center gap-1.5 font-medium"><User className="size-4 text-muted-foreground" aria-hidden />You</h3>
            <ul className="list-disc space-y-1 pl-5 text-sm marker:text-muted-foreground">{guide.agentHelp.youMustDo.map((t, i) => <li key={i}>{t}</li>)}</ul>
          </Card>
        </div>
      </Section>

      {draftTypes.length > 0 && (
        <Section title="Drafts">
          <Drafts slug={appSlug} guideId={guideId} types={draftTypes} claims={claimInfo} />
        </Section>
      )}

      <Section title="Unknowns">
        {guide.unknowns.length === 0 ? (
          <p className="text-sm text-muted-foreground">None.</p>
        ) : (
          <ul className="list-disc space-y-1 pl-5 text-sm marker:text-muted-foreground">{guide.unknowns.map((u, i) => <li key={i}>{u}</li>)}</ul>
        )}
      </Section>

      {factBase && (
        <CollapsibleSection title="Claims and sources" id="claims" count={factBase.claims.length}>
          <div className="rounded-lg border border-border bg-muted/40 p-4">
            <div className="space-y-2">
              {factBase.claims.map((c) => (
                <div key={c.key} id={`claim-${c.key}`} className="scroll-mt-4"><div className="mb-1 text-xs text-muted-foreground">{c.section} · {c.key}</div><ClaimDetail claim={c} /></div>
              ))}
            </div>
            <h3 className="mb-2 mt-4 text-sm font-medium">Sources</h3>
            <div className="flex flex-wrap gap-2">{factBase.sourcesUsed.map((s) => <SourceChip key={s.url} url={s.url} tier={s.tier} />)}</div>
            {factBase.notFound.length > 0 && (
              <>
                <h3 className="mb-1 mt-4 text-sm font-medium">Not found</h3>
                <ul className="list-disc pl-5 text-sm text-muted-foreground">{factBase.notFound.map((n, i) => <li key={i}>{n}</li>)}</ul>
              </>
            )}
          </div>
        </CollapsibleSection>
      )}
      <p className="mt-10 border-t border-border pt-4 text-sm text-muted-foreground">
        <Link href="/method" className="font-medium text-foreground underline underline-offset-2">How this guide was made</Link>
        {" "}· sources, quote checks and how confidence is scored.
      </p>
    </div>
  );
}
