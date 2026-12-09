/** The icon a chip shows, the same one the filter dialog uses for that value. */
export type ActiveFilterIcon =
  | { kind: "unit"; unit: string; mapNoneToPiapro?: boolean }
  | { kind: "character"; characterId: string }
  | { kind: "image"; src: string }
  | { kind: "icon"; icon: string };

/** One applied filter value, shown as a removable chip above a list. */
export type ActiveFilterChip = {
  /** Stable and unique within the bar: `<group>:<value>`. */
  key: string;
  /** The page's own name for the filter field the value belongs to. */
  group: string;
  value: string;
  label: string;
  icon?: ActiveFilterIcon;
};

/** How one filter field of a page turns into chips. */
export type ActiveFilterSpec =
  /** A free-text field: one `Label: value` chip while it is not empty. */
  | { kind: "text"; group: string; label: string; value: string }
  /** A switch: one chip with its label while it is on. */
  | { kind: "toggle"; group: string; label: string; active: boolean; icon?: ActiveFilterIcon }
  /** A multi-select: one chip per selected value. */
  | {
      kind: "values";
      group: string;
      values: readonly string[];
      label: (value: string) => string;
      icon?: (value: string) => ActiveFilterIcon | undefined;
    };

const chip = (
  group: string,
  value: string,
  label: string,
  icon?: ActiveFilterIcon
): ActiveFilterChip => ({ key: `${group}:${value}`, group, value, label, ...(icon && { icon }) });

/** The chips for a page's applied filters, in the order of its specs. */
export const buildActiveFilterChips = (specs: readonly ActiveFilterSpec[]): ActiveFilterChip[] =>
  specs.flatMap((spec): ActiveFilterChip[] => {
    if (spec.kind === "text") {
      const value = spec.value.trim();
      return value ? [chip(spec.group, value, `${spec.label}: ${value}`)] : [];
    }
    if (spec.kind === "toggle") {
      return spec.active ? [chip(spec.group, "true", spec.label, spec.icon)] : [];
    }
    return [...new Set(spec.values)]
      .filter((value) => value.length > 0)
      .map((value) => chip(spec.group, value, spec.label(value), spec.icon?.(value)));
  });

/**
 * The chip that takes focus once `removedKey` is gone: the one after it, else the one before
 * it, else none (the caller then focuses the filter button).
 */
export const getChipFocusTargetKey = (
  keys: readonly string[],
  removedKey: string
): string | null => {
  const index = keys.indexOf(removedKey);
  if (index === -1) return null;
  return keys[index + 1] ?? keys[index - 1] ?? null;
};

/** `values` without `value`. */
export const withoutValue = (values: readonly string[], value: string): string[] =>
  values.filter((entry) => entry !== value);

/**
 * The card unit filter without `unit`. The support unit filter only applies while Virtual
 * Singer (`piapro`) is selected, as in the filter dialog, so removing it drops the support units.
 */
export const removeCardUnitFilter = (
  units: readonly string[],
  supportUnits: readonly string[],
  unit: string
): { unit: string[]; supportUnit: string[] } => {
  const nextUnits = withoutValue(units, unit);
  return { unit: nextUnits, supportUnit: nextUnits.includes("piapro") ? [...supportUnits] : [] };
};

/**
 * The number of results to announce above a list, or null when it is not known.
 *
 * `total` is the first page's `pagination.total` (null when the API left it out). Lists also
 * hide spoilers on the client; when a loaded item was hidden, `total` counts items the list
 * does not show, so the count is the visible results once every page has loaded, and unknown
 * before that.
 */
export const getListResultCount = ({
  total,
  loadedCount,
  visibleCount,
  hasNext
}: {
  total: number | null;
  loadedCount: number;
  visibleCount: number;
  hasNext: boolean;
}): number | null => {
  if (total === null) return null;
  if (visibleCount === loadedCount) return total;
  return hasNext ? null : visibleCount;
};
