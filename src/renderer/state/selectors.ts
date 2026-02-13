import { useAppStore } from "./useAppStore";
import type { PlacedComponent } from "../types/shared";

export function useSelectedComponent(): PlacedComponent | null {
  const id = useAppStore((s) => s.selectedComponentId);
  const placements = useAppStore((s) => s.placements);
  if (!id) return null;
  return placements.find((c) => c.id === id) ?? null;
}

export function usePlacedCountByType(
  type: string,
  variant?: string
): number {
  const placements = useAppStore((s) => s.placements);
  return placements.filter(
    (c) => c.type === type && (variant === undefined || c.variant === variant)
  ).length;
}

export function useIsSimRunning(): boolean {
  return useAppStore((s) => s.simState.running);
}
