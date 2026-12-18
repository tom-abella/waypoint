"use client";

import { useId, useState, type FormEvent } from "react";
import { StarIcon } from "@/components/icons";
import { InlineAlert } from "@/components/ui";
import { errorText } from "@/lib/space";
import type { VisitRating, WouldReturn } from "@/lib/types";

const OPTIONS: { value: WouldReturn; label: string; sub: string }[] = [
  { value: "yes", label: "Yes", sub: "gladly" },
  { value: "maybe", label: "Maybe", sub: "if nearby" },
  { value: "no", label: "No", sub: "once was enough" },
];

export type RatingDraft = { rating: number; wouldReturn: WouldReturn | null; note: string };

export function RatingForm({
  initial,
  onSave,
  onCancel,
  askWouldReturn = true,
}: {
  initial?: VisitRating;
  onSave: (draft: RatingDraft) => Promise<void>;
  onCancel?: () => void;
  askWouldReturn?: boolean;
}) {
  const id = useId();
  const [rating, setRating] = useState(initial?.rating ?? 0);
  const [wouldReturn, setWouldReturn] = useState<WouldReturn | undefined>(
    initial?.would_return ?? undefined,
  );
  const [note, setNote] = useState(initial?.note ?? "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    if (rating < 1) {
      setError("Pick a rating from one to five stars first.");
      return;
    }
    if (askWouldReturn && !wouldReturn) {
      setError("Say whether you'd go back: yes, maybe or no.");
      return;
    }
    setPending(true);
    setError(null);
    try {
      await onSave({ rating, wouldReturn: askWouldReturn ? (wouldReturn ?? null) : null, note });
    } catch (caught) {
      setError(errorText(caught, "Couldn't save your take. Try again."));
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-5 space-y-6" noValidate>
      <fieldset>
        <legend className="label">How was it?</legend>
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Rating out of five">
          {[1, 2, 3, 4, 5].map((value) => (
            <button
              key={value}
              type="button"
              aria-label={`${value} out of 5`}
              aria-pressed={rating === value}
              onClick={() => setRating(value)}
              className="flex h-11 w-11 cursor-pointer items-center justify-center transition-transform hover:-translate-y-0.5 active:translate-y-0"
            >
              <StarIcon
                filled={value <= rating}
                className={`h-8 w-8 transition-colors ${value <= rating ? "text-stamp" : "text-ink/25 hover:text-ink/50"}`}
              />
            </button>
          ))}
          <span className="ml-1 font-mono text-[10.5px] tracking-[0.12em] text-ink-soft uppercase">
            {rating > 0 ? `${rating} / 5` : "Tap a star"}
          </span>
        </div>
      </fieldset>

      {askWouldReturn ? (
        <fieldset>
          <legend className="label">Would you go back?</legend>
          <div className="grid grid-cols-3 gap-2" role="group" aria-label="Would you go back?">
            {OPTIONS.map((option) => {
              const selected = wouldReturn === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setWouldReturn(option.value)}
                  className={`flex min-h-[62px] cursor-pointer flex-col items-center justify-center border-[1.5px] px-2 py-2 text-center transition-[transform,box-shadow,background-color,color,border-color] duration-150 ${
                    selected
                      ? "-translate-x-px -translate-y-px border-ink bg-ink text-paper shadow-[2px_2px_0_var(--color-stamp)]"
                      : "border-ink/35 bg-paper text-ink hover:border-ink hover:bg-sun/40"
                  }`}
                >
                  <span className="text-[15px] leading-tight font-bold">{option.label}</span>
                  <span
                    className={`mt-0.5 font-mono text-[8.5px] tracking-[0.06em] uppercase ${
                      selected ? "text-paper/70" : "text-ink-soft"
                    }`}
                  >
                    {option.sub}
                  </span>
                </button>
              );
            })}
          </div>
        </fieldset>
      ) : null}

      <div>
        <label htmlFor={`${id}-note`} className="label">
          A note for later <span className="normal-case tracking-normal">(optional)</span>
        </label>
        <textarea
          id={`${id}-note`}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          rows={3}
          maxLength={1000}
          placeholder="The window seat, the flat white, the queue at noon…"
          className="field resize-y leading-relaxed"
        />
      </div>

      {error ? <InlineAlert>{error}</InlineAlert> : null}

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className="btn btn-ink" disabled={pending}>
          {pending ? "Saving your take…" : initial ? "Update my take" : "Save my take"}
        </button>
        {onCancel ? (
          <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={pending}>
            Cancel
          </button>
        ) : null}
      </div>
    </form>
  );
}
