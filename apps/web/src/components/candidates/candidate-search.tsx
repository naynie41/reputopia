"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { keepPreviousData, useInfiniteQuery, useQuery } from "@tanstack/react-query";
import type { inferRouterOutputs } from "@trpc/server";
import {
  AVAILABILITIES,
  EXPERIENCE_LEVELS,
  RECENCY_DAYS,
  type CandidateSort,
  type SkillKey,
} from "@sr/core";
import type { AppRouter } from "@/server/trpc/root";
import { useTRPC } from "@/trpc/client";
import { cn } from "@/lib/utils";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  AVAILABILITY_LABEL,
  EXPERIENCE_LABEL,
  formatRelative,
  SKILL_TRACKS,
} from "@/components/rep/format";
import {
  EMPTY_FILTERS,
  filtersToParams,
  hasActiveFilters,
  type CandidateFilters,
} from "./search-params";

type Candidate = inferRouterOutputs<AppRouter>["candidate"]["search"]["items"][number];

const PAGE_SIZE = 20;

const SORT_OPTIONS: { value: CandidateSort; label: string }[] = [
  { value: "recent", label: "Most recently active" },
  { value: "discovery", label: "Discovery score" },
  { value: "objection", label: "Objection handling score" },
  { value: "dmSetting", label: "DM / Cold score" },
  { value: "closing", label: "Closing score" },
  { value: "reps", label: "Most scored reps" },
];

const TRACK_FULL_LABEL: Record<SkillKey, string> = {
  discovery: "Discovery",
  objection: "Objection handling",
  dmSetting: "DM / Cold setting",
  closing: "Closing",
};

const selectClass =
  "h-9 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function useDebouncedValue<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

/** Recruiter candidate search (FR-29). Filters live in the URL so searches are shareable. */
export function CandidateSearch({ initialFilters }: { initialFilters: CandidateFilters }) {
  const trpc = useTRPC();
  const router = useRouter();
  const pathname = usePathname();

  const [filters, setFilters] = useState(initialFilters);
  // Sliders move continuously; query (and URL) only once the user pauses.
  const committed = useDebouncedValue(filters, 300);

  useEffect(() => {
    const qs = filtersToParams(committed).toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }, [committed, pathname, router]);

  const facets = useQuery(trpc.candidate.facets.queryOptions());
  const results = useInfiniteQuery(
    trpc.candidate.search.infiniteQueryOptions(
      { ...committed, limit: PAGE_SIZE },
      {
        getNextPageParam: (last) => last.nextCursor,
        // Keep showing the previous results while a new filter combination loads.
        placeholderData: keepPreviousData,
      },
    ),
  );

  const items = results.data?.pages.flatMap((p) => p.items) ?? [];
  const total = results.data?.pages[0]?.total ?? null;
  const filtering = hasActiveFilters(committed);
  const highlighted = new Set<SkillKey>(
    [
      ...(Object.entries(committed.minScores)
        .filter(([, v]) => (v ?? 0) > 0)
        .map(([k]) => k) as SkillKey[]),
      ...(committed.sort !== "recent" && committed.sort !== "reps" ? [committed.sort] : []),
    ],
  );

  const update = (patch: Partial<CandidateFilters>) => setFilters((f) => ({ ...f, ...patch }));
  const reset = () => setFilters({ ...EMPTY_FILTERS, sort: filters.sort });

  if (results.isError && results.error.data?.code === "FORBIDDEN") {
    return (
      <Shell>
        <div className="mt-8 rounded-lg border border-dashed p-10 text-center">
          <p className="font-medium">Candidate search needs recruiter access</p>
          <p className="mt-1 text-sm text-muted-foreground">
            It&apos;s available to recruiters and managers in an organization.
          </p>
        </div>
      </Shell>
    );
  }

  return (
    <Shell>
      <div className="mt-8 grid gap-8 lg:grid-cols-[280px_1fr]">
        <aside aria-label="Filters" className="space-y-7 lg:sticky lg:top-8 lg:self-start">
          <FilterGroup title="Minimum skill score">
            <div className="space-y-4">
              {SKILL_TRACKS.map((t) => (
                <ScoreThreshold
                  key={t.key}
                  label={TRACK_FULL_LABEL[t.key]}
                  value={filters.minScores[t.key] ?? 0}
                  onChange={(v) => update({ minScores: { ...filters.minScores, [t.key]: v || undefined } })}
                />
              ))}
            </div>
          </FilterGroup>

          <FilterGroup title="Experience">
            <div className="flex flex-wrap gap-1.5">
              {EXPERIENCE_LEVELS.map((lvl) => (
                <ToggleChip
                  key={lvl}
                  pressed={filters.experienceLevels.includes(lvl)}
                  onClick={() => update({ experienceLevels: toggle(filters.experienceLevels, lvl) })}
                >
                  {EXPERIENCE_LABEL[lvl]}
                </ToggleChip>
              ))}
            </div>
          </FilterGroup>

          <FilterGroup title="Industry" htmlFor="industry-filter">
            <IndustryFilter
              options={facets.data?.industries ?? []}
              selected={filters.industries}
              onChange={(industries) => update({ industries })}
            />
          </FilterGroup>

          <FilterGroup title="Last active" htmlFor="recency-filter">
            <select
              id="recency-filter"
              className={selectClass}
              value={filters.activeWithinDays ?? ""}
              onChange={(e) => update({ activeWithinDays: e.target.value ? Number(e.target.value) : null })}
            >
              <option value="">Any time</option>
              {RECENCY_DAYS.map((d) => (
                <option key={d} value={d}>
                  In the last {d} days
                </option>
              ))}
            </select>
          </FilterGroup>

          <FilterGroup title="Availability">
            <div className="flex flex-wrap gap-1.5">
              {AVAILABILITIES.map((a) => (
                <ToggleChip
                  key={a}
                  pressed={filters.availability.includes(a)}
                  onClick={() => update({ availability: toggle(filters.availability, a) })}
                >
                  {AVAILABILITY_LABEL[a]}
                </ToggleChip>
              ))}
            </div>
          </FilterGroup>

          {hasActiveFilters(filters) && (
            <Button variant="outline" size="sm" className="w-full" onClick={reset}>
              Clear filters
            </Button>
          )}
        </aside>

        <section aria-label="Results" className="min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground" aria-live="polite">
              {results.isLoading
                ? "Searching…"
                : total === null
                  ? ""
                  : `${total} ${total === 1 ? "candidate" : "candidates"}${filtering ? " match" : ""}`}
            </p>
            <label className="flex items-center gap-2 text-sm">
              <span className="text-muted-foreground">Sort by</span>
              <select
                className={cn(selectClass, "w-auto")}
                value={filters.sort}
                onChange={(e) => update({ sort: e.target.value as CandidateSort })}
              >
                {SORT_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {results.isLoading ? (
            <ResultsSkeleton />
          ) : results.isError ? (
            <EmptyState title="We couldn't load candidates" body="Try again in a moment." />
          ) : items.length === 0 ? (
            filtering ? (
              <EmptyState
                title="No candidates match these filters"
                body="Scores are rolling averages across every scored rep, so high thresholds narrow the pool fast. Try lowering a threshold or widening the date range."
                action={
                  <Button variant="outline" size="sm" onClick={reset}>
                    Clear filters
                  </Button>
                }
              />
            ) : (
              <EmptyState
                title="No candidates yet"
                body="Practitioners appear here once they share an AI-scored rep with recruiters."
              />
            )
          ) : (
            <>
              <ul
                className={cn(
                  "mt-4 space-y-3 transition-opacity",
                  results.isPlaceholderData && "opacity-60",
                )}
                aria-busy={results.isFetching}
              >
                {items.map((c) => (
                  <li key={c.userId}>
                    <CandidateCard candidate={c} highlighted={highlighted} />
                  </li>
                ))}
              </ul>
              {results.hasNextPage && (
                <div className="mt-6 flex justify-center">
                  <Button
                    variant="outline"
                    disabled={results.isFetchingNextPage}
                    onClick={() => results.fetchNextPage()}
                  >
                    {results.isFetchingNextPage ? "Loading…" : "Load more"}
                  </Button>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-6xl px-8 py-10">
      <h1 className="text-2xl font-bold tracking-tight">Candidates</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Practitioners who&apos;ve shared AI-scored roleplays. Filter by demonstrated skill.
      </p>
      {children}
    </div>
  );
}

function toggle<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

function FilterGroup({
  title,
  htmlFor,
  children,
}: {
  title: string;
  htmlFor?: string;
  children: React.ReactNode;
}) {
  return (
    <fieldset className="space-y-2.5">
      {htmlFor ? (
        <label htmlFor={htmlFor} className="text-sm font-medium">
          {title}
        </label>
      ) : (
        <legend className="mb-2.5 text-sm font-medium">{title}</legend>
      )}
      {children}
    </fieldset>
  );
}

function ScoreThreshold({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  const id = `min-${label.toLowerCase().replace(/\W+/g, "-")}`;
  return (
    <div>
      <div className="flex items-baseline justify-between text-sm">
        <label htmlFor={id} className="text-muted-foreground">
          {label}
        </label>
        <span className={cn("tabular-nums", value > 0 ? "font-medium" : "text-muted-foreground")}>
          {value > 0 ? `≥ ${value}` : "Any"}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={0}
        max={100}
        step={5}
        value={value}
        aria-valuetext={value > 0 ? `At least ${value}` : "Any score"}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-1.5 w-full cursor-pointer accent-primary"
      />
    </div>
  );
}

function ToggleChip({
  pressed,
  onClick,
  children,
}: {
  pressed: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "rounded-full border px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        pressed
          ? "border-primary bg-primary text-primary-foreground"
          : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
      )}
    >
      {children}
    </button>
  );
}

/** Pick from industries in use; each option may stand for several stored spellings. */
function IndustryFilter({
  options,
  selected,
  onChange,
}: {
  options: { label: string; values: string[] }[];
  selected: string[];
  onChange: (values: string[]) => void;
}) {
  const isSelected = (o: { values: string[] }) => o.values.some((v) => selected.includes(v));
  const chosen = options.filter(isSelected);
  const available = options.filter((o) => !isSelected(o));
  // Selected values the pool no longer uses (e.g. from an old link) still show, so they can be removed.
  const orphaned = selected.filter((v) => !options.some((o) => o.values.includes(v)));

  return (
    <div className="space-y-2">
      <select
        id="industry-filter"
        className={selectClass}
        value=""
        disabled={available.length === 0}
        onChange={(e) => {
          const option = available.find((o) => o.label === e.target.value);
          if (option) onChange([...selected, ...option.values]);
        }}
      >
        <option value="">{options.length === 0 ? "No industries yet" : "Add an industry…"}</option>
        {available.map((o) => (
          <option key={o.label} value={o.label}>
            {o.label}
          </option>
        ))}
      </select>
      {(chosen.length > 0 || orphaned.length > 0) && (
        <div className="flex flex-wrap gap-1.5">
          {chosen.map((o) => (
            <RemovableChip
              key={o.label}
              label={o.label}
              onRemove={() => onChange(selected.filter((v) => !o.values.includes(v)))}
            />
          ))}
          {orphaned.map((v) => (
            <RemovableChip key={v} label={v} onRemove={() => onChange(selected.filter((s) => s !== v))} />
          ))}
        </div>
      )}
    </div>
  );
}

function RemovableChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <button
      type="button"
      onClick={onRemove}
      aria-label={`Remove ${label}`}
      className="inline-flex items-center gap-1 rounded-full border border-primary bg-primary px-3 py-1 text-xs font-medium text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {label}
      <span aria-hidden>×</span>
    </button>
  );
}

function CandidateCard({ candidate: c, highlighted }: { candidate: Candidate; highlighted: Set<SkillKey> }) {
  const extraIndustries = c.industries.length - 3;
  return (
    <Link
      href={`/candidates/${c.userId}`}
      className="block rounded-lg border bg-card p-5 transition-colors hover:border-foreground/20 hover:bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className="flex items-start gap-4">
        <Avatar src={c.avatarUrl} name={c.name ?? "Candidate"} className="size-11 shrink-0" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h2 className="font-semibold">{c.name ?? "Unnamed candidate"}</h2>
            {c.lastRepAt && (
              <span className="text-xs text-muted-foreground">Active {formatRelative(c.lastRepAt)}</span>
            )}
          </div>
          {c.headline && <p className="mt-0.5 truncate text-sm text-muted-foreground">{c.headline}</p>}
          <div className="mt-2 flex flex-wrap gap-1.5">
            {c.targetRole && <Badge variant="brand">{c.targetRole}</Badge>}
            {c.experienceLevel && <Badge variant="secondary">{EXPERIENCE_LABEL[c.experienceLevel]}</Badge>}
            {c.availability && (
              <Badge variant={c.availability === "OPEN" ? "success" : "outline"}>
                {AVAILABILITY_LABEL[c.availability]}
              </Badge>
            )}
            {c.industries.slice(0, 3).map((i) => (
              <Badge key={i} variant="outline">
                {i}
              </Badge>
            ))}
            {extraIndustries > 0 && <Badge variant="outline">+{extraIndustries}</Badge>}
          </div>
        </div>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
        {SKILL_TRACKS.map((t) => {
          const value = c.skills[t.key];
          const emphasis = highlighted.has(t.key);
          return (
            <div key={t.key}>
              <dt className={cn("text-xs", emphasis ? "font-medium text-foreground" : "text-muted-foreground")}>
                {t.label}
              </dt>
              <dd className="mt-0.5 flex items-center gap-2">
                <span className={cn("w-7 text-lg tabular-nums", emphasis ? "font-bold" : "font-semibold")}>
                  {value}
                </span>
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted" aria-hidden>
                  <span
                    className={cn("block h-full rounded-full", emphasis ? "bg-primary" : "bg-foreground/25")}
                    style={{ width: `${value}%` }}
                  />
                </span>
              </dd>
            </div>
          );
        })}
      </dl>

      <p className="mt-4 text-xs text-muted-foreground">
        {c.showcasedReps} shared {c.showcasedReps === 1 ? "rep" : "reps"} · {c.repsCount} scored{" "}
        {c.repsCount === 1 ? "rep" : "reps"} in total
      </p>
    </Link>
  );
}

function ResultsSkeleton() {
  return (
    <ul className="mt-4 space-y-3" aria-hidden>
      {[0, 1, 2].map((i) => (
        <li key={i} className="animate-pulse rounded-lg border p-5">
          <div className="flex gap-4">
            <div className="size-11 rounded-full bg-muted" />
            <div className="flex-1 space-y-2">
              <div className="h-4 w-40 rounded bg-muted" />
              <div className="h-3 w-64 rounded bg-muted" />
            </div>
          </div>
          <div className="mt-5 grid grid-cols-4 gap-4">
            {[0, 1, 2, 3].map((j) => (
              <div key={j} className="h-8 rounded bg-muted" />
            ))}
          </div>
        </li>
      ))}
    </ul>
  );
}

function EmptyState({ title, body, action }: { title: string; body: string; action?: React.ReactNode }) {
  return (
    <div className="mt-4 rounded-lg border border-dashed p-10 text-center">
      <p className="font-medium">{title}</p>
      <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">{body}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
