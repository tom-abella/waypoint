"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { Member, SpaceKind, SpaceSummary } from "@/lib/types";

type AppContextValue = {
  userId: string;
  email: string;
  spaceId: string;
  spaceName: string;
  spaceKind: SpaceKind;
  spaces: SpaceSummary[];
  initialMembers: Member[];
};

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ value, children }: { value: AppContextValue; children: ReactNode }) {
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const value = useContext(AppContext);
  if (!value) throw new Error("useApp must be used inside the app layout");
  return value;
}
