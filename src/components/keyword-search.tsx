"use client";

import { useId, useState, type FormEvent } from "react";
import { SearchIcon } from "@/components/icons";

export function KeywordSearch({
  placeholder,
  pending,
  onSearch,
  buttonLabel = "Search",
}: {
  placeholder: string;
  pending: boolean;
  onSearch: (query: string) => void;
  buttonLabel?: string;
}) {
  const id = useId();
  const [value, setValue] = useState("");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = value.trim();
    if (!query || pending) return;
    onSearch(query);
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-2.5 sm:flex-row" role="search">
      <label htmlFor={id} className="sr-only">
        Search places
      </label>
      <div className="relative min-w-0 flex-1">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 h-4.5 w-4.5 -translate-y-1/2 text-ink-soft" />
        <input
          id={id}
          type="search"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder={placeholder}
          className="field pl-10"
          disabled={pending}
          autoComplete="off"
          enterKeyHint="search"
        />
      </div>
      <button type="submit" className="btn btn-ink shrink-0" disabled={pending || !value.trim()}>
        {pending ? "Looking…" : buttonLabel}
      </button>
    </form>
  );
}
